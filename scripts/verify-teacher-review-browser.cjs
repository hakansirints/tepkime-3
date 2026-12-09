// GELİŞTİRME: teacher review page (ogretmen.html). Remove together with the page before release.
// Checks: per-symptom reasons for all 66 pairs, the homepage card, marking + notes kept across a reload,
// and the two Word downloads (valid .docx parts, notes and summary inside).
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http'), assert = require('node:assert/strict');
let pw; try { pw = require('playwright'); } catch { pw = require(path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')); }
const root = path.resolve(__dirname, '..'), output = path.join(root, 'artifacts', 'ogretmen-inceleme'); fs.mkdirSync(output, { recursive: true });
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };

// Entries of a stored (uncompressed) ZIP, as the page writes it.
function unzip(buffer) {
  const files = {};
  let i = 0;
  while (buffer.readUInt32LE(i) === 0x04034b50) {
    assert.equal(buffer.readUInt16LE(i + 8), 0, 'docx entries are stored');
    const size = buffer.readUInt32LE(i + 18), nameLength = buffer.readUInt16LE(i + 26), extra = buffer.readUInt16LE(i + 28);
    const name = buffer.toString('utf8', i + 30, i + 30 + nameLength), start = i + 30 + nameLength + extra;
    files[name] = buffer.toString('utf8', start, start + size);
    i = start + size;
  }
  return files;
}
function checkDocx(file, expect) {
  const parts = unzip(fs.readFileSync(file));
  for (const name of ['[Content_Types].xml', '_rels/.rels', 'word/_rels/document.xml.rels', 'word/styles.xml', 'word/document.xml']) assert(parts[name], file + ': has ' + name);
  const doc = parts['word/document.xml'];
  assert(/^<\?xml[^>]+\?><w:document[\s\S]+<\/w:document>$/.test(doc), file + ': document.xml is one w:document');
  assert.equal((doc.match(/<w:tbl>/g) || []).length, (doc.match(/<\/w:tbl>/g) || []).length, file + ': tables are closed');
  assert(!/undefined|NaN/.test(doc), file + ': no undefined values');
  for (const text of expect) assert(doc.includes(text), file + ': contains ' + text);
  return doc;
}

(async () => {
  const server = http.createServer((req, res) => {
    const file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
    if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (err, body) => { res.writeHead(err ? 404 : 200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }); res.end(err ? 'not found' : body); });
  });
  const port = await new Promise(r => server.listen(0, '127.0.0.1', () => r(server.address().port)));
  const base = `http://127.0.0.1:${port}/`;
  const browser = await pw.chromium.launch({ headless: true, executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
  const errors = [];
  try {
    // 1 · homepage card: visible beside the steps, inside the viewport, on desktop and landscape phones.
    for (const [name, width, height, mobile] of [['masaustu', 1366, 768, false], ['mobil-yatay-667x375', 667, 375, true], ['mobil-yatay-844x390', 844, 390, true]]) {
      const page = await browser.newPage({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile });
      page.on('pageerror', e => errors.push(name + ': ' + e.message));
      await page.addInitScript(() => { localStorage.setItem('mebi_hide_welcome_modal', 'true'); });
      await page.goto(base + 'index.html', { waitUntil: 'networkidle' });
      await page.waitForSelector('.entrance-teacher');
      const box = await page.evaluate(() => {
        const a = document.querySelector('.entrance-teacher').getBoundingClientRect(), s = document.querySelector('.entrance-journey').getBoundingClientRect();
        return { top: a.top, bottom: a.bottom, left: a.left, right: a.right, stepsBottom: s.bottom, stepsLeft: s.left, stepsRight: s.right, vh: innerHeight, href: document.querySelector('.entrance-teacher').getAttribute('href') };
      });
      assert.equal(box.href, 'ogretmen.html', name + ': card links to the review page');
      assert(box.top >= box.stepsBottom - 1, name + ': card sits under the steps');
      assert(box.bottom <= box.vh, name + ': card fits in the viewport');
      assert(Math.abs(box.left - box.stepsLeft) < 2 && box.right <= box.stepsRight + 2, name + ': card is as wide as the steps');
      await page.screenshot({ path: path.join(output, 'ana-sayfa-' + name + '.png') });
      await page.close();
    }

    // 2 · review page
    const context = await browser.newContext({ viewport: { width: 1366, height: 860 }, acceptDownloads: true });
    const page = await context.newPage();
    page.on('pageerror', e => errors.push('review: ' + e.message));
    await page.addInitScript(() => { localStorage.setItem('mebi_hide_welcome_modal', 'true'); });
    await page.goto(base + 'index.html', { waitUntil: 'networkidle' });
    await page.click('.entrance-teacher');
    await page.waitForURL(/ogretmen\.html$/);
    await page.waitForSelector('.tr-pair');

    // Reasons: every pair, every symptom, matching the scientific outcome.
    const audit = await page.evaluate(() => {
      const pairs = MebiReasons.all(), bad = [];
      pairs.forEach(p => {
        const oc = MebiPrediction.outcomes(MebiData.getReaction(p.ids[0], p.ids[1]));
        const want = { gas: oc.gas ? 'Var' : 'Yok', precipitate: oc.precipitate ? 'Var' : 'Yok', color: oc.color ? 'Var' : 'Yok', temp: oc.temp === 'up' ? 'Arttı' : oc.temp === 'down' ? 'Azaldı' : 'Değişmedi' };
        Object.keys(want).forEach(k => {
          const r = p.rows[k];
          if (!r || r.value !== want[k]) bad.push(p.pair + ' ' + k + ' value');
          if (!r || r.text.length < 30 || /undefined|NaN|null/.test(r.text) || !/[.]$/.test(r.text)) bad.push(p.pair + ' ' + k + ' text: ' + (r && r.text));
        });
        if (/Azaldı|Arttı/.test(p.rows.temp.value) && !/ΔT ≈ [+−]\d/.test(p.rows.temp.text)) bad.push(p.pair + ' temp has no ΔT');
      });
      return { count: pairs.length, bad };
    });
    assert.equal(audit.count, 66, '66 pairs');
    assert.deepEqual(audit.bad, [], 'every reason is complete and matches the outcome');
    assert.equal(await page.locator('#trList .tr-row').count(), 264, '264 rows');
    assert.equal(await page.textContent('#trDone'), '0', 'nothing marked yet');

    // Why the page exists and where the reasons are used: note, four screenshots, four questions.
    assert.match(await page.textContent('.tr-why'), /Ölçme ve değerlendirme[\s\S]*3\. öneri[\s\S]*gerekçeli geri bildirim/, 'the page names the teacher request it serves');
    assert(await page.evaluate(() => document.querySelector('.tr-why').getBoundingClientRect().top < innerHeight), 'the note is in the first screen');
    assert.equal(await page.locator('#trSteps figure').count(), 4, 'four usage screenshots');
    for (let i = 0; i < 4; i++) {
      await page.locator('#trSteps img').nth(i).scrollIntoViewIfNeeded();
      await page.waitForFunction(n => { const im = document.querySelectorAll('#trSteps img')[n]; return im.complete && im.naturalWidth > 0; }, i);
    }
    // Screenshots: a grid, no sideways scroll; a click opens the large view; arrows move, Esc closes.
    assert.equal(await page.evaluate(() => document.getElementById('trSteps').scrollWidth - document.getElementById('trSteps').clientWidth), 0, 'no sideways scroll in the screenshots');
    await page.locator('#trSteps .tr-zoom').nth(1).click();
    assert(await page.isVisible('#trLb'), 'a click opens the large view');
    assert.equal(await page.textContent('#trLbN'), '2 / 4', 'the clicked shot is shown');
    assert(await page.evaluate(() => { const r = document.getElementById('trLbImg').getBoundingClientRect(); return r.width > innerWidth * 0.6; }), 'the large view is large');
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.textContent('#trLbN'), '3 / 4', 'arrow key moves to the next shot');
    assert.match(await page.textContent('#trLbCap'), /Gerekçeler açılır/, 'caption follows the shot');
    await page.screenshot({ path: path.join(output, 'buyuk-gorunum.png') });
    await page.keyboard.press('Escape');
    assert(await page.isHidden('#trLb'), 'Esc closes the large view');
    assert(await page.evaluate(() => document.activeElement.classList.contains('tr-zoom')), 'focus returns to the screenshot');
    assert.equal(await page.locator('#trQuestions fieldset').count(), 4, 'four usage questions');
    await page.locator('label:has(> input[name="trQ_timing"][value="Uygun"])').click();
    await page.locator('label:has(> input[name="trQ_level"][value="Ağır"])').click();
    await page.fill('#trUsageNote', 'Model aşamasında da görünsün.');

    // Marks, notes and general note survive a reload; the page asks for no name.
    assert.equal(await page.locator('#trName').count(), 0, 'no name field');
    await page.click('.tr-pair[data-pair="0"] .tr-all');
    await page.click('.tr-pair[data-pair="0"] .tr-row[data-row="temp"] .tr-mark[data-s="fix"]');
    assert.equal(await page.evaluate(() => document.activeElement.tagName), 'TEXTAREA', 'the note box gets focus');
    await page.keyboard.type('Isı alan demek yeterli.');
    await page.click('.tr-pair[data-pair="2"] .tr-row[data-row="gas"] .tr-mark[data-s="q"]');
    await page.keyboard.type('Kabarcık görünür mü?');
    await page.fill('#trGeneral', 'Genel not deneme.');
    await page.reload(); await page.waitForSelector('.tr-pair');
    assert.equal(await page.textContent('#trDone'), '5', 'five rows marked after reload');
    assert(await page.isChecked('input[name="trQ_level"][value="Ağır"]'), 'usage answer kept');
    assert.equal(await page.inputValue('#trUsageNote'), 'Model aşamasında da görünsün.', 'usage note kept');
    assert.equal(await page.inputValue('.tr-pair[data-pair="0"] .tr-row[data-row="temp"] textarea'), 'Isı alan demek yeterli.', 'note kept');
    assert.equal(await page.getAttribute('.tr-pair[data-pair="0"] .tr-row[data-row="gas"] .tr-mark[data-s="ok"]', 'aria-pressed'), 'true', '“hepsi uygun” marked the row');

    // Filters
    await page.click('[data-filter="fix"]');
    assert.equal(await page.locator('#trList .tr-row').count(), 1, 'Düzeltme filter: one row');
    await page.click('[data-filter="q"]');
    assert.equal(await page.locator('#trList .tr-row').count(), 1, 'Soru filter: one row');
    await page.click('[data-filter="todo"]');
    assert.equal(await page.locator('#trList .tr-row').count(), 259, 'İncelenmedi filter: the rest');
    await page.click('[data-filter="all"]');
    await page.fill('#trSearch', 'Cu(NO');
    assert.equal(await page.locator('#trList .tr-pair').count(), 11, 'search by pair');
    await page.fill('#trSearch', '');
    // Toggling the same mark again clears it.
    await page.click('.tr-pair[data-pair="1"] .tr-row[data-row="gas"] .tr-mark[data-s="ok"]');
    await page.click('.tr-pair[data-pair="1"] .tr-row[data-row="gas"] .tr-mark[data-s="ok"]');
    assert.equal(await page.textContent('#trDone'), '5', 'second click clears the mark');
    await page.evaluate(() => scrollTo(0, 0));
    await page.screenshot({ path: path.join(output, 'inceleme-sayfasi.png') });

    // Job 8 · second section: the report's set-up and the 0–1–2 rubric (3 criteria + the optional Model rows).
    await page.click('#trTabReport');
    assert(await page.isHidden('#trViewReasons') && await page.isVisible('#trViewReport'), 'report tab shows its own section');
    assert(await page.isHidden('[aria-labelledby="trFilterTitle"]'), 'pair filters are hidden on the report tab');
    assert.match(await page.textContent('#trSub'), /Ölçüt ve öğretmen raporu/, 'subtitle follows the tab');
    assert.equal(await page.textContent('#trTotal'), '/ 12 satır incelendi', 'rubric progress');
    assert.equal(await page.locator('#trRSteps figure').count(), 3, 'three report screenshots');
    for (let i = 0; i < 3; i++) {
      await page.locator('#trRSteps img').nth(i).scrollIntoViewIfNeeded();
      await page.waitForFunction(n => { const im = document.querySelectorAll('#trRSteps img')[n]; return im.complete && im.naturalWidth > 0; }, i);
    }
    assert.equal(await page.locator('#trRQuestions fieldset').count(), 5, 'five report decisions');
    assert(!/dengede|tükendi \/ arttı/.test(await page.textContent('#trRQuestions')), 'the equilibrium question is settled, not asked');
    assert.equal(await page.locator('#trRList .tr-row').count(), 12, 'rubric rows: 3 × 3 and the optional Model rows');
    const printed = await page.evaluate(() => MebiTeacherReport.RUBRIC.map(r => r.levels.join('|')).join('|'));
    const shown = await page.evaluate(() => [...document.querySelectorAll('#trRList .tr-pair:not(.is-optional) .tr-row .tr-text')].map(e => e.textContent).join('|'));
    assert.equal(shown, printed, 'the teacher reviews exactly the rubric the report prints');
    await page.locator('label:has(> input[name="trRQ_layout"][value="Önce bir özet sayfası olsun"])').click();
    await page.click('#trRList .tr-row[data-rid="evidence|2"] .tr-mark[data-s="fix"]');
    await page.keyboard.type('Kanıtta örnek cümle olsun.');
    await page.click('#trRList .tr-row[data-rid="reason|0"] .tr-mark[data-s="ok"]');
    await page.fill('#trRNote', 'Rapor güzel.');
    await page.evaluate(() => scrollTo(0, 0));
    await page.screenshot({ path: path.join(output, 'olcut-ust.png') });
    await page.locator('#trRList').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(output, 'olcut-liste.png') });
    await page.reload(); await page.waitForSelector('#trRList .tr-pair');
    assert(await page.isVisible('#trViewReport'), 'the report tab stays open after a reload (#olcut)');
    assert.equal(await page.evaluate(() => document.getElementById('trRSteps').scrollWidth - document.getElementById('trRSteps').clientWidth), 0, 'no sideways scroll in the report screenshots');
    assert.equal(await page.textContent('#trDone'), '2', 'two rubric rows marked after reload');
    assert.equal(await page.inputValue('#trRList .tr-row[data-rid="evidence|2"] textarea'), 'Kanıtta örnek cümle olsun.', 'rubric note kept');
    assert(await page.isChecked('input[name="trRQ_layout"][value="Önce bir özet sayfası olsun"]'), 'report decision kept');
    await page.focus('#trTabReport'); await page.keyboard.press('ArrowLeft');
    assert(await page.isVisible('#trViewReasons'), 'arrow key moves to the reasons tab');
    assert.equal(await page.textContent('#trDone'), '5', 'reason progress is back');

    // Column headings: one heading row per card, above the rows; buttons named under the headings.
    assert.equal(await page.locator('#trList .tr-pair').count(), await page.locator('#trList .tr-pair > .tr-head').count(), 'every reasons card has a heading row');
    assert.match(await page.textContent('#trList .tr-pair .tr-head'), /Belirti.*Gözlenen.*Gerekçe.*Uygun.*Düzelt.*Soru/, 'reason headings');
    const align = await page.evaluate(() => { const h = document.querySelector('#trList .tr-head .tr-h-acts').children, b = document.querySelector('#trList .tr-row .tr-acts').children;
      return [0, 1, 2].map(i => Math.abs((h[i].getBoundingClientRect().left + h[i].getBoundingClientRect().right) - (b[i].getBoundingClientRect().left + b[i].getBoundingClientRect().right)) / 2); });
    assert(align.every(d => d < 1.5), 'button names sit over their buttons ' + align);
    assert.equal(await page.locator('#trRList .tr-pair > .tr-head').count(), 2, 'rubric cards have heading rows');
    assert.match(await page.textContent('#trRList .tr-head'), /Ölçüt.*Puan.*Ne zaman verilir/, 'rubric headings');

    // Word downloads: each tab has its own document.
    assert.equal(await page.textContent('#trDownload'), 'Gerekçe dönütümü Word olarak indir', 'reasons tab button');
    const [feedback] = await Promise.all([page.waitForEvent('download'), page.click('#trDownload')]);
    assert.match(feedback.suggestedFilename(), /^ogretmen-donutu-gerekceler-\d{4}-\d{2}-\d{2}\.docx$/, 'reasons file name');
    const feedbackFile = path.join(output, 'ogretmen-donutu-gerekceler.docx'); await feedback.saveAs(feedbackFile);
    const doc = checkDocx(feedbackFile, ['Belirti gerekçeleri', 'Genel not deneme.', 'Isı alan demek yeterli.', 'Kabarcık görünür mü?', '1. Kullanım yeri hakkında görüş', 'Model aşamasında da görünsün.', 'Ağır', '2. Düzeltme ve sorular', '3. Tüm gerekçeler', 'İncelenen satır: 5 / 264', 'w:orient="landscape"']);
    assert(doc.includes('<w:vertAlign w:val="subscript"/>'), 'formula subscripts are Word subscripts');
    assert(!/İnceleyen/.test(doc), 'the document asks for no name');
    assert(!/Kanıtta örnek cümle|Rapor güzel|Önce bir özet sayfası/.test(doc), 'the reasons document carries nothing of the rubric');
    assert.match(await page.textContent('#trStatus'), /1 düzeltme, 1 soru/, 'status after download');
    const [blank] = await Promise.all([page.waitForEvent('download'), page.click('#trBlank')]);
    assert.equal(blank.suggestedFilename(), 'bos-inceleme-gerekceler.docx', 'blank reasons file name');
    const blankFile = path.join(output, 'bos-inceleme-gerekceler.docx'); await blank.saveAs(blankFile);
    const empty = checkDocx(blankFile, ['Öğretmen inceleme belgesi', '1. Kullanım yeri hakkında görüş', 'Uygun / Ağır / Fazla basit', '2. Tüm gerekçeler']);
    assert(!empty.includes('Isı alan demek yeterli.') && !empty.includes('Deneme Öğretmen') && !empty.includes('Model aşamasında') && !/Önce bir özet sayfası/.test(empty), 'blank document carries no marks');

    await page.click('#trTabReport');
    assert.equal(await page.textContent('#trDownload'), 'Ölçüt dönütümü Word olarak indir', 'report tab button');
    const [rfeed] = await Promise.all([page.waitForEvent('download'), page.click('#trDownload')]);
    assert.match(rfeed.suggestedFilename(), /^ogretmen-donutu-olcut-raporu-\d{4}-\d{2}-\d{2}\.docx$/, 'report file name');
    const rFile = path.join(output, 'ogretmen-donutu-olcut-raporu.docx'); await rfeed.saveAs(rFile);
    const rdoc = checkDocx(rFile, ['Ölçüt ve öğretmen raporu', 'Genel not deneme.', '1. Raporun kullanımı hakkında görüş', 'Önce bir özet sayfası olsun', 'Rapor güzel.', '2. Düzeltme ve sorular', 'Kanıtta örnek cümle olsun.', '3. 0–1–2 ölçüt', 'İncelenen ölçüt satırı: 2 / 12']);
    assert(!/Isı alan demek yeterli|Kabarcık görünür mü|Tüm gerekçeler/.test(rdoc), 'the report document carries nothing of the reasons');
    const [rblank] = await Promise.all([page.waitForEvent('download'), page.click('#trBlank')]);
    assert.equal(rblank.suggestedFilename(), 'bos-inceleme-olcut-raporu.docx', 'blank report file name');
    const rbFile = path.join(output, 'bos-inceleme-olcut-raporu.docx'); await rblank.saveAs(rbFile);
    const rempty = checkDocx(rbFile, ['Öğretmen inceleme belgesi', '1. Raporun kullanımı hakkında görüş', 'Uygun / Önce bir özet sayfası olsun / Kararsızım', '2. 0–1–2 ölçüt']);
    assert(!/Kanıtta örnek cümle|Rapor güzel|Deneme Öğretmen/.test(rempty), 'blank report document carries no marks');
    await page.locator('#trRList').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(output, 'olcut-baslikli.png') });
    await page.click('#trTabReasons');

    // Phone width: no sideways scroll.
    await page.setViewportSize({ width: 390, height: 844 });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'no horizontal scroll at 390px');
    assert(await page.isHidden('#trList .tr-head .tr-h-text'), 'phone: the long headings move into the rows');
    await page.locator('#trList .tr-pair').first().scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(output, 'inceleme-telefon.png') });
    await context.close();

    assert.deepEqual(errors, [], 'no page errors');
    console.log('verify-teacher-review-browser: ok');
  } finally {
    await browser.close(); server.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
