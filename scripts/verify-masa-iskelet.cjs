// Yeni düzen (B sistemi) çalışma masası iskeleti: js/arayuz/masa.js + css/10-yerlesim/{ekranlar,masa,eylem-cubugu,cekmece}.css.
// scripts/masa-onizleme.html üzerinde (test sunucusu onu kök adresten verir) üç ekran türünde denetler:
//  - ekran türü tek yerden belirlenir (html[data-ekran]) ve pencere dönünce değişir;
//  - masa: görev solda, yan panel sağda 380 px, eylem çubuğu görev alanının altında; Deney'de sol panel 300 px;
//  - yatay: yan panel çekmecede (kapalıyken görünmez), düğmeyle açılır, Esc ve perde kapatır, odak geri döner;
//    Deney'de yan panel kalıcı sütun, sol panel dar ray;
//  - dikey: tek sütun, yan panel alttan sayfa, eylem çubuğu pencerenin altında; Deney'de sahne üstte;
//  - hiçbir boyutta yatay taşma yok; iskeletin hiçbir kuralı !important kullanmıyor.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), assert = require('node:assert/strict');
let pw; try { pw = require('playwright'); } catch { pw = require(path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')); }
const root = path.resolve(__dirname, '..'), output = path.join(root, 'artifacts', 'masa-iskelet'); fs.mkdirSync(output, { recursive: true });
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };

for (const f of ['ekranlar', 'masa', 'eylem-cubugu', 'cekmece']) {
  const css = fs.readFileSync(path.join(root, 'css/10-yerlesim', f + '.css'), 'utf8');
  assert(!/!important/.test(css), f + '.css uses !important');
  assert(/@layer yerlesim/.test(css), f + '.css is not in the yerlesim layer');
  assert(!/@media[^{]*(max|min)-(width|height)/.test(css.replace(/@container[^{]*/g, '')), f + '.css writes its own screen limit');
}

const probe = () => {
  const R = s => { const e = typeof s === 'string' ? document.querySelector(s) : s; if (!e) return null; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height, vis: cs.visibility !== 'hidden' && cs.display !== 'none' && r.width > 0 && r.right > 0 && r.left < innerWidth && r.top < innerHeight }; };
  return { ekran: document.documentElement.dataset.ekran, cekmece: document.documentElement.dataset.cekmece || '', vw: innerWidth, vh: innerHeight,
    taşma: document.documentElement.scrollWidth > innerWidth + 1, masa: R('.masa'), gorev: R('.masa-gorev'), yan: R('.masa-yan'), sol: R('.masa-sol'),
    eylem: R('.masa-eylem'), ac: R('.masa-yan-ac'), perde: R('.masa-perde'), sahne: R('.masa-sahne'),
    odak: document.activeElement ? (document.activeElement.className || document.activeElement.tagName) : '',
    acExpanded: document.querySelector('.masa-yan-ac') ? document.querySelector('.masa-yan-ac').getAttribute('aria-expanded') : null };
};
const near = (a, b, msg, tol = 1.5) => assert(Math.abs(a - b) <= tol, msg + ' ' + a + ' vs ' + b);

(async () => {
  const server = require('node:http').createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const file = path.resolve(root, '.' + (url === '/masa-onizleme.html' ? '/scripts' + url : url));
    if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (err, body) => { res.writeHead(err ? 404 : 200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }); res.end(err ? 'not found' : body); });
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port + '/masa-onizleme.html';
  const browser = await pw.chromium.launch({ headless: true, executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
  const errors = [];
  try {
    const SIZES = [['masa', 1440, 900, false], ['masa', 1024, 768, false], ['yatay', 844, 390, true], ['yatay', 568, 320, true], ['dikey', 390, 844, true], ['dikey', 360, 740, true]];
    for (const [tur, width, height, mobile] of SIZES) {
      const ctx = await browser.newContext({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1 });
      const page = await ctx.newPage(), tag = width + 'x' + height;
      page.on('pageerror', e => errors.push(tag + ' ' + e.message));
      // Görev ekranı
      await page.goto(base + '?ornek=gorev', { waitUntil: 'networkidle' });
      let p = await page.evaluate(probe);
      assert.equal(p.ekran, tur, tag + ' ekran türü');
      assert(!p.taşma, tag + ' yatay taşma');
      near(p.masa.b, height, tag + ' masa pencerenin altına kadar');
      assert(p.eylem.vis, tag + ' eylem çubuğu görünür');
      near(p.eylem.b, tur === 'dikey' ? height : p.gorev.b, tag + ' eylem çubuğu altta');
      if (tur === 'masa') {
        near(p.yan.w, 380, tag + ' yan panel genişliği');
        near(p.yan.r, width, tag + ' yan panel sağda');
        near(p.gorev.r, p.yan.l, tag + ' görev yan panelin solunda');
        assert(!p.ac || !p.ac.vis, tag + ' masada çekmece düğmesi yok');
        assert(p.eylem.r <= p.yan.l + 1, tag + ' eylem çubuğu görev alanının altında, yan panelin altında değil');
      } else {
        assert(!p.yan.vis, tag + ' çekmece kapalıyken yan panel görünmez');
        assert(p.ac && p.ac.vis, tag + ' çekmece düğmesi görünür');
        near(p.gorev.w, width, tag + ' görev tam genişlik');
        await page.click('.masa-yan-ac'); await page.waitForTimeout(320);
        p = await page.evaluate(probe);
        assert.equal(p.cekmece, 'acik', tag + ' çekmece açıldı');
        assert(p.yan.vis, tag + ' açık çekmece görünür');
        assert.equal(p.acExpanded, 'true', tag + ' aria-expanded');
        assert(/masa-yan-kapat/.test(p.odak), tag + ' odak çekmecede: ' + p.odak);
        if (tur === 'yatay') near(p.yan.r, width, tag + ' çekmece sağda'); else near(p.yan.b, height, tag + ' sayfa altta');
        await page.screenshot({ path: path.join(output, tag + '-cekmece.png') });
        await page.keyboard.press('Escape'); await page.waitForTimeout(320);
        p = await page.evaluate(probe);
        assert.equal(p.cekmece, '', tag + ' Esc kapattı');
        assert(!p.yan.vis, tag + ' kapandı');
        assert(/masa-yan-ac/.test(p.odak), tag + ' odak düğmeye döndü: ' + p.odak);
        await page.click('.masa-yan-ac'); await page.waitForTimeout(320);
        const pr = await page.evaluate(() => { const r = document.querySelector('.masa-perde').getBoundingClientRect(); return [r.left + 10, r.top + 10]; });
        await page.mouse.click(pr[0], pr[1]); await page.waitForTimeout(320);
        assert.equal((await page.evaluate(probe)).cekmece, '', tag + ' perde kapattı');
      }
      await page.screenshot({ path: path.join(output, tag + '-gorev.png') });
      // Deney: sol panel + sahne + kalıcı yan panel
      await page.goto(base + '?ornek=deney', { waitUntil: 'networkidle' });
      p = await page.evaluate(probe);
      assert(!p.taşma, tag + ' deney yatay taşma');
      assert(p.sahne.vis && p.sahne.h > 80, tag + ' sahne görünür');
      if (tur === 'masa') { near(p.sol.w, 300, tag + ' sol panel'); near(p.sol.l, 0, tag + ' sol panel solda'); near(p.yan.w, 380, tag + ' gözlem paneli'); }
      if (tur === 'yatay') { near(p.sol.w, 128, tag + ' ölçüm rayı'); assert(p.yan.vis, tag + ' gözlem paneli yerinde'); near(p.yan.w, Math.min(270, Math.max(224, width * .32)), tag + ' gözlem paneli genişliği'); assert(!p.ac || !p.ac.vis, tag + ' kalıcı panelde çekmece düğmesi yok'); }
      if (tur === 'dikey') { near(p.sahne.t, p.masa.t, tag + ' sahne üstte'); near(p.sahne.h, height * .38, tag + ' sahne bandı', 3); assert(p.sol.t >= p.sahne.b - 1, tag + ' ölçüm sahnenin altında'); near(p.eylem.b, height, tag + ' deney eylem çubuğu en altta'); }
      await page.screenshot({ path: path.join(output, tag + '-deney.png') });
      if (tur === 'yatay') {
        await page.goto(base + '?ornek=deney&sol=acik', { waitUntil: 'networkidle' });
        near((await page.evaluate(probe)).sol.w, 256, tag + ' açık ölçüm alanı');
      }
      // Laboratuvara dönüş: sahne, yan panel çekmecede
      await page.goto(base + '?ornek=sahne', { waitUntil: 'networkidle' });
      p = await page.evaluate(probe);
      assert(!p.taşma && p.sahne.vis, tag + ' dönüş sahnesi');
      if (tur !== 'masa') assert(!p.yan.vis, tag + ' dönüşte yan panel çekmecede');
      await ctx.close();
    }
    // Pencere dönünce ekran türü değişir ve açık çekmece masaya geçince kapanır.
    const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await page.goto(base + '?ornek=gorev&cekmece=acik', { waitUntil: 'networkidle' });
    assert.equal((await page.evaluate(probe)).cekmece, 'acik');
    await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(200);
    assert.equal((await page.evaluate(probe)).ekran, 'dikey', 'dönünce dikey');
    await page.setViewportSize({ width: 1280, height: 800 }); await page.waitForTimeout(200);
    const son = await page.evaluate(probe);
    assert.equal(son.ekran, 'masa', 'genişleyince masa');
    assert.equal(son.cekmece, '', 'masaya geçince çekmece kapandı');
    await ctx.close();
    assert.deepEqual(errors, []);
    console.log('masa iskelet ok: masa, yatay, dikey; çekmece, deney, dönüş');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
