/* GELİŞTİRME: öğretmen inceleme sayfası (ogretmen.html). Yayından önce kaldırılır.
 * The teacher marks each reason ✓ (uygun), ✎ (düzeltme) or ? (soru) with an optional note.
 * Marks stay in this browser (localStorage); the feedback leaves the page only as a Word file
 * (.docx, built here without libraries: WordprocessingML in a stored ZIP). */
(function(root) {
  'use strict';
  var KEY = 'tepkime_teacher_review_v1';
  var SYMPTOMS = root.MebiReasons.SYMPTOMS;
  var PAIRS = root.MebiReasons.all();
  var MARK_NAMES = { ok: 'Uygun', fix: 'Düzeltme', q: 'Soru' };
  var FILTERS = [['all', 'Hepsi'], ['todo', 'İncelenmedi'], ['fix', 'Düzeltme'], ['q', 'Soru']];
  // Teacher's view on where and when the reasons appear (asked beside the screenshots above the list).
  var QUESTIONS = [
    ['timing', 'Gerekçeler, öğrenci açıklamasını yazıp kaydettikten sonra açılsın.', ['Uygun', 'Daha önce açılsın (karşılaştırmada)', 'Kararsızım']],
    ['which', 'Gözleminden farklı ya da emin olmadığı satırların gerekçesi açık gelsin; aynı olanlar “Neden?” düğmesiyle açılsın.', ['Uygun', 'Hepsi açık gelsin', 'Hepsi düğmeyle açılsın']],
    ['level', 'Gerekçelerin dil düzeyi öğrencileriniz için', ['Uygun', 'Ağır', 'Fazla basit']],
    ['length', 'Gerekçelerin uzunluğu', ['Uygun', 'Daha kısa olsun', 'Daha ayrıntılı olsun']]
  ];
  // Job 8 · second section: the 0–1–2 rubric printed on the teacher report, and the report's set-up.
  var REPORT = root.MebiTeacherReport;
  var RUBRIC_ROWS = [];
  REPORT.RUBRIC.concat(REPORT.MODEL_CRITERION ? [REPORT.MODEL_CRITERION] : []).forEach(function(r) {
    r.levels.forEach(function(text, i) { RUBRIC_ROWS.push({ id: r.key + '|' + i, crit: r, level: i, text: text, optional: r === REPORT.MODEL_CRITERION }); });
  });
  var R_QUESTIONS = [
    ['feedback', 'Raporda sitenin otomatik dönütü (Kanıt ve Tanecik için “= Uyumlu / ≠ Kısmen farklı”) görünsün.', ['Uygun', 'Görünmesin', 'Kararsızım']],
    ['paper', 'Puanları yazdırılan kâğıtta verirsiniz; ekranda puanlama yok.', ['Uygun', 'Ekranda da puanlayabileyim', 'Kararsızım']],
    ['layout', 'Her deney ayrı bir A4 sayfa; özet sayfası yok.', ['Uygun', 'Önce bir özet sayfası olsun', 'Kararsızım']],
    ['model', 'Tanecik modeli ve denklem raporda yer alır ama puanlanmaz.', ['Uygun', '4. ölçüt “Model” eklensin', 'Kararsızım']],
    ['saves', 'Açıklamanın ve modelin kaç kez kaydedildiği raporda görünsün.', ['Uygun', 'Görünmesin', 'Kararsızım']]
  ];
  var SUBS = { reasons: 'Belirti gerekçeleri · önce kullanım yeri hakkında görüşünüz, sonra 66 tepkime çiftinin gerekçeleri',
    report: 'Ölçüt ve öğretmen raporu · önce raporun kullanım yeri ve kararlar, sonra 0–1–2 ölçüt açıklamaları' };
  var state = load(), filter = 'all', view = 'reasons';

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function(c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function load() {
    try { var s = JSON.parse(localStorage.getItem(KEY) || '{}'); return { marks: s.marks || {}, general: s.general || '', usage: s.usage || {}, usageNote: s.usageNote || '', rmarks: s.rmarks || {}, rusage: s.rusage || {}, rnote: s.rnote || '' }; }
    catch (e) { return { marks: {}, general: '', usage: {}, usageNote: '', rmarks: {}, rusage: {}, rnote: '' }; }
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }
  // Marks are keyed by reagent ids, so they survive changes in pair order or wording.
  function markId(pair, key) { return pair.ids.join('|') + '|' + key; }
  function mark(pair, key) { return state.marks[markId(pair, key)] || {}; }
  function symptomName(key) { return SYMPTOMS.filter(function(s) { return s[0] === key; })[0][1]; }
  function counts() {
    var c = { ok: 0, fix: 0, q: 0, done: 0, total: PAIRS.length * SYMPTOMS.length };
    PAIRS.forEach(function(pair) { SYMPTOMS.forEach(function(s) { var m = mark(pair, s[0]); if (m.s) { c[m.s]++; c.done++; } }); });
    return c;
  }

  function rubricCounts() {
    var c = { ok: 0, fix: 0, q: 0, done: 0, total: RUBRIC_ROWS.length };
    RUBRIC_ROWS.forEach(function(r) { var m = state.rmarks[r.id] || {}; if (m.s) { c[m.s]++; c.done++; } });
    return c;
  }

  // ---------- page
  function progress() {
    var c = view === 'report' ? rubricCounts() : counts();
    $('trDone').textContent = c.done;
    $('trTotal').textContent = '/ ' + c.total + ' satır incelendi';
    $('trTrack').innerHTML = [['ok', 'var(--ok)'], ['fix', 'var(--fix)'], ['q', 'var(--q)']].map(function(x) {
      return '<i style="width:' + (c[x[0]] / c.total * 100) + '%;background:' + x[1] + '" title="' + MARK_NAMES[x[0]] + ': ' + c[x[0]] + '"></i>';
    }).join('');
  }
  function filtersHTML() {
    $('trFilter').innerHTML = FILTERS.map(function(f) {
      return '<button class="tr-chip" type="button" data-filter="' + f[0] + '" aria-pressed="' + (f[0] === filter) + '">' + f[1] + '</button>';
    }).join('');
  }
  function rowHTML(pair, pi, key, name) {
    var m = mark(pair, key), s = m.s || '', id = 'trNote' + pi + key, row = pair.rows[key];
    function button(v, glyph, label) {
      return '<button class="tr-mark" type="button" data-s="' + v + '" data-pair="' + pi + '" data-key="' + key + '" aria-pressed="' + (s === v) + '" aria-label="' + name + ': ' + label + '" title="' + label + '">' + glyph + '</button>';
    }
    var note = s === 'fix' || s === 'q' ? '<div class="tr-note"><label for="' + id + '">' + (s === 'fix' ? 'Önerdiğiniz metin ya da düzeltme' : 'Sorunuz') + '</label>' +
      '<textarea id="' + id + '" data-pair="' + pi + '" data-key="' + key + '" placeholder="' + (s === 'fix' ? 'Gerekçeyi nasıl yazalım?' : 'Neyi merak ediyorsunuz?') + '">' + esc(m.n || '') + '</textarea></div>' : '';
    return '<div class="tr-row' + (s ? ' is-' + s : '') + '" data-row="' + key + '"><span class="tr-k">' + name + '</span><span class="tr-v" data-h="Gözlenen">' + esc(row.value) + '</span>' +
      '<span class="tr-text" data-h="Gerekçe">' + esc(row.text) + '</span><span class="tr-acts">' + button('ok', '✓', 'Uygun') + button('fix', '✎', 'Düzeltme öner') + button('q', '?', 'Soru sor') + '</span>' + note + '</div>';
  }
  // Column headings above the rows of a card; buttons already carry their own labels, so screen readers skip it.
  function headHTML(k, v, text) {
    return '<div class="tr-head" aria-hidden="true"><span>' + k + '</span><span class="tr-h-mid">' + v + '</span><span class="tr-h-text">' + text + '</span>' +
      '<span class="tr-h-acts"><span>Uygun</span><span>Düzelt</span><span>Soru</span></span></div>';
  }
  function draw() {
    var q = $('trSearch').value.trim().toLowerCase(), kind = $('trKind').value;
    var html = PAIRS.map(function(pair, pi) {
      if (q && pair.pair.toLowerCase().indexOf(q) < 0 && String(pair.title).toLowerCase().indexOf(q) < 0) return '';
      if (kind && pair.type !== kind) return '';
      var rows = SYMPTOMS.filter(function(s) { var m = mark(pair, s[0]).s; return filter === 'all' || (filter === 'todo' && !m) || m === filter; });
      if (!rows.length) return '';
      return '<section class="tr-pair" data-pair="' + pi + '" aria-label="' + esc(pair.pair) + '"><div class="tr-pair-head"><h3>' + esc(pair.pair) + '</h3><span class="tr-type">' + esc(pair.title) + '</span>' +
        '<button class="tr-all" type="button" data-all="' + pi + '">Bu çiftin hepsi uygun ✓</button></div>' +
        (pair.net ? '<div class="tr-eq">' + esc(pair.net) + '</div>' : '') +
        (pair.teacherNote ? '<div class="tr-teacher-note" role="note"><b>Öğretmen notu</b> (öğrenciye gösterilmez) · ' + esc(pair.teacherNote) + '</div>' : '') + headHTML('Belirti', 'Gözlenen', 'Gerekçe (öğrenciye gösterilen)') +
        rows.map(function(s) { return rowHTML(pair, pi, s[0], s[1]); }).join('') + '</section>';
    }).join('');
    $('trList').innerHTML = html || '<p class="tr-empty">Bu süzgece uyan satır yok.</p>';
    progress();
  }
  function questionsHTML() {
    $('trQuestions').innerHTML = QUESTIONS.map(function(q) {
      return '<fieldset class="tr-q"><legend>' + esc(q[1]) + '</legend><div class="tr-opts">' + q[2].map(function(o) {
        return '<label><input type="radio" name="trQ_' + q[0] + '" value="' + esc(o) + '"' + (state.usage[q[0]] === o ? ' checked' : '') + '>' + esc(o) + '</label>';
      }).join('') + '</div></fieldset>';
    }).join('');
  }
  function status(text) { $('trStatus').textContent = text; }
  function rubricRowHTML(r) {
    var m = state.rmarks[r.id] || {}, s = m.s || '', id = 'trRNote_' + r.id.replace('|', '_'), name = r.crit.name + ' ' + r.level + ' puan';
    function button(v, glyph, label) {
      return '<button class="tr-mark" type="button" data-s="' + v + '" data-rid="' + r.id + '" aria-pressed="' + (s === v) + '" aria-label="' + esc(name) + ': ' + label + '" title="' + label + '">' + glyph + '</button>';
    }
    var note = s === 'fix' || s === 'q' ? '<div class="tr-note"><label for="' + id + '">' + (s === 'fix' ? 'Önerdiğiniz metin ya da düzeltme' : 'Sorunuz') + '</label>' +
      '<textarea id="' + id + '" data-rid="' + r.id + '" placeholder="' + (s === 'fix' ? 'Açıklamayı nasıl yazalım?' : 'Neyi merak ediyorsunuz?') + '">' + esc(m.n || '') + '</textarea></div>' : '';
    return '<div class="tr-row tr-rub' + (s ? ' is-' + s : '') + '" data-rid="' + r.id + '">' +
      '<span class="tr-k">' + (r.level === 0 ? esc(r.crit.name) + '<small>' + esc(r.crit.q) + '</small>' : '') + '</span><span class="tr-v">' + r.level + ' puan</span>' +
      '<span class="tr-text">' + esc(r.text) + '</span><span class="tr-acts">' + button('ok', '✓', 'Uygun') + button('fix', '✎', 'Düzeltme öner') + button('q', '?', 'Soru sor') + '</span>' + note + '</div>';
  }
  function drawRubric() {
    var head = headHTML('Ölçüt', 'Puan', 'Ne zaman verilir');
    var optional = RUBRIC_ROWS.filter(function(r) { return r.optional; });
    $('trRList').innerHTML = '<section class="tr-pair"><div class="tr-pair-head"><h3>' + REPORT.RUBRIC.map(function(r) { return esc(r.name); }).join(' · ') + '</h3><span class="tr-type">raporun her sayfasında basılı · öğretmen ve öğrenci öz değerlendirmesi</span></div>' + head +
      RUBRIC_ROWS.filter(function(r) { return !r.optional; }).map(rubricRowHTML).join('') + '</section>' +
      (optional.length ? '<section class="tr-pair is-optional"><div class="tr-pair-head"><h3>Model</h3><span class="tr-type">önerilen 4. ölçüt · yalnızca 4. soruya göre</span></div>' + head +
      optional.map(rubricRowHTML).join('') + '</section>' : '');
    progress();
  }
  function rQuestionsHTML() {
    $('trRQuestions').innerHTML = R_QUESTIONS.map(function(q) {
      return '<fieldset class="tr-q"><legend>' + esc(q[1]) + '</legend><div class="tr-opts">' + q[2].map(function(o) {
        return '<label><input type="radio" name="trRQ_' + q[0] + '" value="' + esc(o) + '"' + (state.rusage[q[0]] === o ? ' checked' : '') + '>' + esc(o) + '</label>';
      }).join('') + '</div></fieldset>';
    }).join('');
  }
  function setView(next, focus) {
    view = next === 'report' ? 'report' : 'reasons';
    Array.prototype.forEach.call(document.querySelectorAll('[data-view-pane]'), function(el) { el.hidden = el.dataset.viewPane !== view; });
    Array.prototype.forEach.call(document.querySelectorAll('#trTabs [data-view]'), function(b) {
      var on = b.dataset.view === view; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; if (on && focus) b.focus();
    });
    $('trSub').textContent = SUBS[view];
    try { history.replaceState(null, '', view === 'report' ? '#olcut' : location.pathname + location.search); } catch (e) {}
    wordButtons();
    progress();
  }

  // ---------- Word (.docx)
  var SUB = '₀₁₂₃₄₅₆₇₈₉', SUP = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁺': '+', '⁻': '−' };
  function xml(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  // Unicode sub/superscript digits and charges become real Word sub/superscript runs.
  function runs(text, o) {
    o = o || {};
    var out = '', buf = '', mode = '';
    function props(v) { return '<w:rPr>' + (o.b ? '<w:b/>' : '') + (o.color ? '<w:color w:val="' + o.color + '"/>' : '') + '<w:sz w:val="' + (o.sz || 20) + '"/>' + (v ? '<w:vertAlign w:val="' + v + '"/>' : '') + '</w:rPr>'; }
    function flush() { if (buf) out += '<w:r>' + props(mode) + '<w:t xml:space="preserve">' + xml(buf) + '</w:t></w:r>'; buf = ''; }
    Array.from(String(text)).forEach(function(ch) {
      var m = '', c = ch;
      if (SUB.indexOf(ch) > -1) { m = 'subscript'; c = String(SUB.indexOf(ch)); } else if (SUP[ch]) { m = 'superscript'; c = SUP[ch]; }
      if (m !== mode) { flush(); mode = m; }
      buf += c;
    });
    flush();
    return out;
  }
  function para(text, o) {
    o = o || {};
    return '<w:p><w:pPr>' + (o.heading ? '<w:keepNext/><w:spacing w:before="240" w:after="120"/><w:outlineLvl w:val="' + (o.heading - 1) + '"/>' : '<w:spacing w:after="' + (o.after == null ? 120 : o.after) + '"/>') + '</w:pPr>' + runs(text, o) + '</w:p>';
  }
  function table(widths, head, rows) {
    function cell(t, w, o) {
      o = o || {};
      return '<w:tc><w:tcPr><w:tcW w:w="' + w + '" w:type="dxa"/>' + (o.fill ? '<w:shd w:val="clear" w:color="auto" w:fill="' + o.fill + '"/>' : '') + '</w:tcPr>' + para(t, { b: o.b, sz: 19, after: 40, color: o.color }) + '</w:tc>';
    }
    var borders = '<w:tblBorders>' + ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(function(s) { return '<w:' + s + ' w:val="single" w:sz="4" w:color="CBD5E1"/>'; }).join('') + '</w:tblBorders>';
    return '<w:tbl><w:tblPr><w:tblW w:w="' + widths.reduce(function(a, b) { return a + b; }, 0) + '" w:type="dxa"/>' + borders +
      '<w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="90" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tblCellMar></w:tblPr>' +
      '<w:tblGrid>' + widths.map(function(w) { return '<w:gridCol w:w="' + w + '"/>'; }).join('') + '</w:tblGrid>' +
      '<w:tr><w:trPr><w:tblHeader/></w:trPr>' + head.map(function(h, i) { return cell(h, widths[i], { b: true, fill: 'E0F2FE' }); }).join('') + '</w:tr>' +
      rows.map(function(r) { return '<w:tr><w:trPr><w:cantSplit/></w:trPr>' + r.map(function(c, i) { return typeof c === 'object' ? cell(c.t, widths[i], c) : cell(c, widths[i]); }).join('') + '</w:tr>'; }).join('') +
      '</w:tbl>' + para('', { after: 60 });
  }
  var FILL = { ok: 'F0FDFA', fix: 'FFFBEB', q: 'F5F3FF' }, COLOR = { ok: '0F766E', fix: 'B45309', q: '7C3AED' };
  // Two separate documents: 'reasons' (belirti gerekçeleri) and 'report' (ölçüt ve öğretmen raporu).
  var DOC_TITLES = { reasons: 'Belirti gerekçeleri', report: 'Ölçüt ve öğretmen raporu' };
  function documentXML(blank, kind) {
    kind = kind === 'report' ? 'report' : 'reasons';
    var c = kind === 'report' ? rubricCounts() : counts(), today = new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
    var body = para('Tepkime Arenası · ' + DOC_TITLES[kind], { b: true, sz: 36, color: '1E3A8A' }) +
      para(blank ? 'Öğretmen inceleme belgesi' : 'Öğretmen inceleme dönütü', { sz: 26, color: '475569', after: 200 }) +
      table([2600, 11400], ['Bilgi', ''], [
        ['Tarih', blank ? '' : today],
        ['Özet', blank ? '' : (kind === 'report' ? 'İncelenen ölçüt satırı: ' : 'İncelenen satır: ') + c.done + ' / ' + c.total + ' · Uygun: ' + c.ok + ' · Düzeltme: ' + c.fix + ' · Soru: ' + c.q],
        ['Genel not', blank ? '' : state.general]]);
    if (kind === 'report') body += reportXML(blank);
    else body += reasonsXML(blank);
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + body +
      '<w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar w:top="900" w:right="900" w:bottom="900" w:left="900" w:header="400" w:footer="400" w:gutter="0"/></w:sectPr></w:body></w:document>';
  }
  function reasonsXML(blank) {
    var body = para('1. Kullanım yeri hakkında görüş', { heading: 1, b: true, sz: 28, color: '1E3A8A' }) +
      para('Gerekçeler, öğrenci gözlemini bilimsel gözlemle karşılaştırdıktan sonra her satırın yanında “Neden?” olarak gösterilecek; öğrenci açıklamasını kaydedene kadar kilitli kalacak.', { sz: 19, color: '475569' }) +
      table([8400, 5600], ['Öneri', 'Görüş'], QUESTIONS.map(function(q) { return [q[1], blank ? q[2].join(' / ') : (state.usage[q[0]] || '')]; })
        .concat([['Eklemek istedikleriniz', blank ? '' : state.usageNote]]));
    if (!blank) {
      var flagged = [];
      PAIRS.forEach(function(pair) { SYMPTOMS.forEach(function(s) {
        var m = mark(pair, s[0]);
        if (m.s === 'fix' || m.s === 'q') flagged.push([pair.pair, s[1], pair.rows[s[0]].text, { t: MARK_NAMES[m.s], b: true, color: COLOR[m.s] }, { t: m.n || '', fill: FILL[m.s] }]);
      }); });
      body += para('2. Düzeltme ve sorular', { heading: 1, b: true, sz: 28, color: '1E3A8A' }) +
        (flagged.length ? table([2200, 1300, 5400, 1300, 3800], ['Çift', 'Belirti', 'Sitedeki gerekçe', 'İşaret', 'Öğretmen önerisi / sorusu'], flagged)
          : para('Düzeltme ya da soru işaretlenmedi.', { color: '475569' }));
    }
    body += para((blank ? '2. ' : '3. ') + 'Tüm gerekçeler', { heading: 1, b: true, sz: 28, color: '1E3A8A' }) +
      para(blank ? 'Her satır için “Not” sütununa uygun, düzeltme önerisi ya da sorunuzu yazabilirsiniz.' : 'Word’de ekleme yapmak isterseniz “Not” sütununa yazabilirsiniz. ✓ işaretli satırlar uygun bulunmuştur.', { sz: 19, color: '475569' });
    var rows = [];
    PAIRS.forEach(function(pair) { SYMPTOMS.forEach(function(s) {
      var m = blank ? {} : mark(pair, s[0]), r = pair.rows[s[0]];
      var note = m.s === 'ok' ? '✓' : m.s === 'fix' ? '✎ ' + (m.n || '') : m.s === 'q' ? '? ' + (m.n || '') : '';
      rows.push([{ t: pair.pair, b: true }, s[1], { t: r.value, b: true, color: '0F766E' }, r.text, { t: note, fill: FILL[m.s] }]);
    }); });
    return body + table([2100, 1100, 1100, 6400, 3300], ['Çift', 'Belirti', 'Gözlem', 'Gerekçe', 'Not'], rows);
  }
  function reportXML(blank) {
    var body = para('1. Raporun kullanımı hakkında görüş', { heading: 1, b: true, sz: 28, color: '1E3A8A' }) +
      para('Öğrenci raporu laboratuvar günlüğünden açar; her deney bir A4 sayfadır. Öğretmen Kanıt, Tanecik ve Gerekçe için kâğıtta 0, 1 ya da 2 puan verir.', { sz: 19, color: '475569' }) +
      table([8400, 5600], ['Öneri', 'Görüş'], R_QUESTIONS.map(function(q) { return [q[1], blank ? q[2].join(' / ') : (state.rusage[q[0]] || '')]; })
        .concat([['Eklemek istedikleriniz', blank ? '' : state.rnote]]));
    if (!blank) {
      var flagged = RUBRIC_ROWS.filter(function(r) { var m = state.rmarks[r.id] || {}; return m.s === 'fix' || m.s === 'q'; }).map(function(r) {
        var m = state.rmarks[r.id];
        return [{ t: r.crit.name, b: true }, String(r.level), r.text, { t: MARK_NAMES[m.s], b: true, color: COLOR[m.s] }, { t: m.n || '', fill: FILL[m.s] }];
      });
      body += para('2. Düzeltme ve sorular', { heading: 1, b: true, sz: 28, color: '1E3A8A' }) +
        (flagged.length ? table([2000, 900, 6000, 1300, 3800], ['Ölçüt', 'Puan', 'Sitedeki açıklama', 'İşaret', 'Öğretmen önerisi / sorusu'], flagged)
          : para('Düzeltme ya da soru işaretlenmedi.', { color: '475569' }));
    }
    body += para((blank ? '2. ' : '3. ') + '0–1–2 ölçüt', { heading: 1, b: true, sz: 28, color: '1E3A8A' }) +
      para(blank ? 'Her satır için “Not” sütununa uygun, düzeltme önerisi ya da sorunuzu yazabilirsiniz.' : 'Word’de ekleme yapmak isterseniz “Not” sütununa yazabilirsiniz. ✓ işaretli satırlar uygun bulunmuştur.', { sz: 19, color: '475569' });
    return body + table([2400, 900, 7300, 3400], ['Ölçüt', 'Puan', 'Açıklama', 'Not'], RUBRIC_ROWS.map(function(r) {
      var m = blank ? {} : state.rmarks[r.id] || {};
      var note = m.s === 'ok' ? '✓' : m.s === 'fix' ? '✎ ' + (m.n || '') : m.s === 'q' ? '? ' + (m.n || '') : '';
      return [{ t: r.level === 0 ? r.crit.name + (r.optional ? ' (önerilen 4. ölçüt)' : '') : '', b: true }, { t: String(r.level), b: true, color: '0F766E' }, r.text, { t: note, fill: FILL[m.s] }];
    }));
  }
  var STYLES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="20"/><w:lang w:val="tr-TR"/></w:rPr></w:rPrDefault></w:docDefaults></w:styles>';
  var CONTENT_TYPES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>';
  var RELS = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>';
  var DOC_RELS = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>';

  // Minimal ZIP writer (stored, no compression): enough for a .docx.
  var CRC = (function() { var t = [], c, n, k; for (n = 0; n < 256; n++) { c = n; for (k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(bytes) { var c = 0xFFFFFFFF; for (var i = 0; i < bytes.length; i++) c = CRC[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(files) {
    var enc = new TextEncoder(), parts = [], central = [], offset = 0;
    function head(size) { var b = new Uint8Array(size); return { b: b, v: new DataView(b.buffer) }; }
    files.forEach(function(f) {
      var name = enc.encode(f.name), data = enc.encode(f.data), crc = crc32(data);
      var l = head(30); l.v.setUint32(0, 0x04034b50, true); l.v.setUint16(4, 20, true); l.v.setUint16(6, 0x0800, true);
      l.v.setUint32(14, crc, true); l.v.setUint32(18, data.length, true); l.v.setUint32(22, data.length, true); l.v.setUint16(26, name.length, true);
      parts.push(l.b, name, data);
      var c = head(46); c.v.setUint32(0, 0x02014b50, true); c.v.setUint16(4, 20, true); c.v.setUint16(6, 20, true); c.v.setUint16(8, 0x0800, true);
      c.v.setUint32(16, crc, true); c.v.setUint32(20, data.length, true); c.v.setUint32(24, data.length, true); c.v.setUint16(28, name.length, true); c.v.setUint32(42, offset, true);
      central.push(c.b, name);
      offset += 30 + name.length + data.length;
    });
    var size = central.reduce(function(s, b) { return s + b.length; }, 0);
    var e = head(22); e.v.setUint32(0, 0x06054b50, true); e.v.setUint16(8, files.length, true); e.v.setUint16(10, files.length, true); e.v.setUint32(12, size, true); e.v.setUint32(16, offset, true);
    return new Blob(parts.concat(central, [e.b]), { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  }
  function docx(blank, kind) {
    return zip([{ name: '[Content_Types].xml', data: CONTENT_TYPES }, { name: '_rels/.rels', data: RELS },
      { name: 'word/_rels/document.xml.rels', data: DOC_RELS }, { name: 'word/styles.xml', data: STYLES }, { name: 'word/document.xml', data: documentXML(blank, kind) }]);
  }
  function download(blob, name) {
    var a = document.createElement('a'), url = URL.createObjectURL(blob);
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function() { URL.revokeObjectURL(url); }, 1000);
  }
  function isoDate() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }

  // ---------- events
  $('trFilter').addEventListener('click', function(e) { var b = e.target.closest('[data-filter]'); if (!b) return; filter = b.dataset.filter; filtersHTML(); draw(); });
  $('trSearch').addEventListener('input', draw);
  $('trKind').addEventListener('change', draw);
  $('trList').addEventListener('click', function(e) {
    var b = e.target.closest('.tr-mark');
    if (b) {
      var pair = PAIRS[+b.dataset.pair], id = markId(pair, b.dataset.key), m = state.marks[id] || {};
      m.s = m.s === b.dataset.s ? '' : b.dataset.s;
      if (!m.s && !m.n) delete state.marks[id]; else state.marks[id] = m;
      save(); draw();
      var t = $('trNote' + b.dataset.pair + b.dataset.key);
      if (t) t.focus(); else { var same = document.querySelector('.tr-mark[data-pair="' + b.dataset.pair + '"][data-key="' + b.dataset.key + '"][data-s="' + b.dataset.s + '"]'); if (same) same.focus(); }
      return;
    }
    var all = e.target.closest('[data-all]');
    if (all) {
      var p = PAIRS[+all.dataset.all];
      SYMPTOMS.forEach(function(s) { var id = markId(p, s[0]); if (!(state.marks[id] || {}).s) state.marks[id] = { s: 'ok' }; });
      save(); draw();
    }
  });
  $('trList').addEventListener('input', function(e) {
    var t = e.target.closest('textarea'); if (!t) return;
    var id = markId(PAIRS[+t.dataset.pair], t.dataset.key);
    (state.marks[id] = state.marks[id] || {}).n = t.value; save();
  });
  $('trGeneral').value = state.general;
  $('trGeneral').addEventListener('input', function(e) { state.general = e.target.value; save(); });
  // The Word buttons download the document of the open tab; each section has its own file.
  var FILE = { reasons: 'gerekceler', report: 'olcut-raporu' };
  function wordButtons() {
    // The heading names the open tab's document, so each button fits on one line.
    $('trWordTitle').textContent = view === 'report' ? 'Ölçüt belgesi · Word' : 'Gerekçe belgesi · Word';
    $('trDownload').textContent = 'Dönütlerimi indir';
    $('trBlank').textContent = 'Boş belgeyi indir';
  }
  $('trDownload').addEventListener('click', function() {
    var c = view === 'report' ? rubricCounts() : counts();
    download(docx(false, view), 'ogretmen-donutu-' + FILE[view] + '-' + isoDate() + '.docx');
    status(DOC_TITLES[view] + ' belgesi indirildi: ' + c.done + ' satır incelendi, ' + c.fix + ' düzeltme, ' + c.q + ' soru. ' +
      (view === 'report' ? 'Gerekçeler sekmesinin belgesi ayrıdır.' : 'Ölçüt sekmesinin belgesi ayrıdır.'));
  });
  $('trBlank').addEventListener('click', function() {
    download(docx(true, view), 'bos-inceleme-' + FILE[view] + '.docx');
    status('Boş ' + DOC_TITLES[view].toLocaleLowerCase('tr') + ' belgesi indirildi. Notlarınızı doğrudan Word’de yazabilirsiniz.');
  });

  $('trUsageNote').value = state.usageNote;
  $('trUsageNote').addEventListener('input', function(e) { state.usageNote = e.target.value; save(); });
  $('trQuestions').addEventListener('change', function(e) {
    var r = e.target.closest('input[type="radio"]'); if (!r) return;
    state.usage[r.name.replace('trQ_', '')] = r.value; save();
  });
  // Screenshots sit in a grid; a click opens the large view (← → between the shots of that section, Esc closes).
  var lb = $('trLb'), lbSet = [], lbAt = 0, lbBack = null;
  Array.prototype.forEach.call(document.querySelectorAll('.tr-steps img'), function(img) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'tr-zoom'; b.setAttribute('aria-label', 'Büyük göster: ' + img.alt);
    img.parentNode.insertBefore(b, img); b.appendChild(img);
  });
  function lbShow(i) {
    lbAt = (i + lbSet.length) % lbSet.length;
    var f = lbSet[lbAt], img = f.querySelector('img');
    $('trLbImg').src = img.currentSrc || img.src; $('trLbImg').alt = img.alt;
    $('trLbCap').innerHTML = f.querySelector('figcaption').innerHTML;
    $('trLbN').textContent = (lbAt + 1) + ' / ' + lbSet.length;
  }
  function lbClose() { lb.hidden = true; document.body.style.overflow = ''; if (lbBack) lbBack.focus(); }
  document.addEventListener('click', function(e) {
    var z = e.target.closest('.tr-zoom');
    if (z) {
      lbSet = Array.prototype.slice.call(z.closest('.tr-steps').querySelectorAll('figure')); lbBack = z;
      lbShow(lbSet.indexOf(z.closest('figure'))); lb.hidden = false; document.body.style.overflow = 'hidden'; $('trLbClose').focus();
      return;
    }
    if (lb.hidden) return;
    var a = e.target.closest('.tr-lb-arrow');
    if (a) lbShow(lbAt + +a.dataset.d);
    else if (e.target.closest('.tr-lb-x') || e.target === lb || e.target.classList.contains('tr-lb-mid')) lbClose();
  });
  document.addEventListener('keydown', function(e) {
    if (lb.hidden) return;
    if (e.key === 'Escape') lbClose();
    else if (e.key === 'ArrowRight') lbShow(lbAt + 1);
    else if (e.key === 'ArrowLeft') lbShow(lbAt - 1);
    else if (e.key === 'Tab') { // keep focus inside the dialog
      var f = lb.querySelectorAll('button:not([style*="none"])'), list = Array.prototype.filter.call(f, function(b) { return b.offsetParent; });
      var i = list.indexOf(document.activeElement), n = e.shiftKey ? i - 1 : i + 1;
      e.preventDefault(); list[(n + list.length) % list.length].focus();
    }
  });
  // Section tabs; the arrow keys move between them, as in a tab list.
  $('trTabs').addEventListener('click', function(e) { var b = e.target.closest('[data-view]'); if (b) setView(b.dataset.view); });
  $('trTabs').addEventListener('keydown', function(e) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault(); setView(view === 'reasons' ? 'report' : 'reasons', true);
  });
  $('trRList').addEventListener('click', function(e) {
    var b = e.target.closest('.tr-mark'); if (!b) return;
    var id = b.dataset.rid, m = state.rmarks[id] || {};
    m.s = m.s === b.dataset.s ? '' : b.dataset.s;
    if (!m.s && !m.n) delete state.rmarks[id]; else state.rmarks[id] = m;
    save(); drawRubric();
    var t = document.querySelector('#trRList textarea[data-rid="' + id + '"]');
    if (t) t.focus(); else { var same = document.querySelector('#trRList .tr-mark[data-rid="' + id + '"][data-s="' + b.dataset.s + '"]'); if (same) same.focus(); }
  });
  $('trRList').addEventListener('input', function(e) {
    var t = e.target.closest('textarea'); if (!t) return;
    (state.rmarks[t.dataset.rid] = state.rmarks[t.dataset.rid] || {}).n = t.value; save();
  });
  $('trRNote').value = state.rnote;
  $('trRNote').addEventListener('input', function(e) { state.rnote = e.target.value; save(); });
  $('trRQuestions').addEventListener('change', function(e) {
    var r = e.target.closest('input[type="radio"]'); if (!r) return;
    state.rusage[r.name.replace('trRQ_', '')] = r.value; save();
  });

  filtersHTML();
  questionsHTML();
  rQuestionsHTML();
  draw();
  drawRubric();
  setView(location.hash === '#olcut' ? 'report' : 'reasons');
  root.MebiTeacherReview = { documentXML: documentXML, docx: docx, counts: counts, rubricCounts: rubricCounts, setView: setView };
})(window);
