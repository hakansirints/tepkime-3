/* Job 8 · Printable teacher report and the 0–1–2 rubric.
 * There is no server: the records live in this browser, so the student opens the report here,
 * prints it or saves it as PDF ("PDF olarak kaydet") and hands it in. One A4 page per experiment:
 * prediction, observation and comparison, signs that differ from the scientific observation,
 * the three-part explanation with the site's feedback and the teacher's 0 · 1 · 2 boxes,
 * the particle model and the equation, then the rubric. Scoring is on paper only. */
(function(root) {
  'use strict';
  // The rubric is printed on every page and reviewed on the teacher page (ogretmen.html).
  // Teacher review ("Önerilen kısa değerlendirme ölçütleri"): four criteria, 0 Eksik · 1 Gelişiyor · 2 Yeterli,
  // for the teacher's assessment and the student's self-assessment. The level texts are the teacher's.
  var LEVELS = ['Eksik', 'Gelişiyor', 'Yeterli'];
  var RUBRIC = [
    { key:'observation', name:'Gözlem', q:'Ne gözledim?', levels:['Kayıt yok', 'Genel ifade', 'Belirti ve ölçüm belirli'] },
    { key:'evidence', name:'Kanıtla açıklama', q:'Gözlemim açıklamamı nasıl destekliyor?', levels:['Gerekçe yok', 'Kısmi ilişki', 'Gözlem ve tanecik ilişkili'] },
    { key:'model', name:'Model', q:'Tanecikler ve denklem', levels:['Türler karışık', 'Kısmen doğru', 'Roller ve korunum uygun'] },
    { key:'revision', name:'Modeli geliştirme', q:'Yeni kanıtla neyi düzelttim?', levels:['Değişiklik yok', 'Gerekçesiz değişiklik', 'Yeni kanıta dayalı düzeltme'] }
  ];
  // The former optional fourth criterion is now part of the rubric.
  var MODEL_CRITERION = null;
  var NAME_KEY = 'tepkime_arenasi_report_name';
  var SIGNS = [['gas', 'Kabarcık'], ['precipitate', 'Yeni katı'], ['color', 'Renk'], ['temp', 'Sıcaklık']];
  var PRED = { yes:'Var', no:'Yok', unsure:'Emin değilim', up:'Artar', down:'Azalır', flat:'Belirgin değişmez' };
  var OBS = { yes:'Var', no:'Yok', unsure:'Emin değilim', up:'Arttı', down:'Azaldı', flat:'Belirgin değişmedi' };
  var STATUS = { same:'= Uyumlu', partial:'≠ Kısmen farklı', different:'≠ Farklı', teacher:'◌ Öğretmene kalır' };
  var PRODUCT = { gas:'gaz', solid:'katı', water:'su', other:'suda' };

  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"]/g, function(c) { return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]; }); }
  function read(key, fallback) { try { var v = JSON.parse(root.localStorage.getItem(key)); return v || fallback; } catch (e) { return fallback; } }
  function num(n) { return Number(n).toLocaleString('tr-TR', { minimumFractionDigits:1, maximumFractionDigits:1 }); }
  function today() { return new Date().toLocaleDateString('tr-TR', { day:'numeric', month:'long', year:'numeric' }); }
  function savedName() { try { return root.localStorage.getItem(NAME_KEY) || ''; } catch (e) { return ''; } }
  function saveName(name) { try { root.localStorage.setItem(NAME_KEY, String(name || '').slice(0, 80)); } catch (e) {} }

  function observationOf(c) {
    if (!c || !c.explanationId) return null;
    return read('tepkime_arenasi_observations_v1', []).filter(function(o) { return o && o.record && o.record.id === c.explanationId; })[0] || null;
  }
  // Experiments that can go in the report: saved in the lab notebook with their observation record.
  function available(collection) {
    return (collection || []).map(function(c, i) { return { index:i, entry:c, ok:!!observationOf(c) }; });
  }
  function safe(fn, fallback) { try { return fn(); } catch (e) { return fallback; } }

  // Names and amounts depend on the condition the experiment was done in, not on the one chosen now.
  function experimentAsDone(c, n) {
    var D = root.MebiData, record = observationOf(c).record, pair = record.pair || String(c.pair || '').split('|');
    var now = D.reactionCondition(pair[0], pair[1]);
    D.setReactionCondition(pair[0], pair[1], c.condition || record.reactionCondition || null);
    try { return experiment(c, n); } finally { D.setReactionCondition(pair[0], pair[1], now); }
  }
  function experiment(c, n) {
    var D = root.MebiData, entry = observationOf(c), record = entry.record, pair = record.pair || String(c.pair || '').split('|');
    var rx = D.getReaction(pair[0], pair[1], c.condition || record.reactionCondition || null);
    var base = root.TepkimeArenasi && root.TepkimeArenasi.state || {};
    var s = Object.assign({}, base, { selectedSlot1:pair[0], selectedSlot2:pair[1], activeReaction:rx, observation:{ record:record }, explanation:null, particleModel:null, nonReaction:null });
    var science = {};
    safe(function() { root.MebiObservation.scienceKeyRows(s, record).forEach(function(r) { science[r.key] = r; }); });
    var pred = (record.prediction && record.prediction.answers) || {};
    // Teacher review: the first observation record is kept; a corrected sign shows its first answer too.
    var first = record.revisions && record.revisions.length ? record.revisions[0].answers || {} : null;
    var signs = SIGNS.map(function(k) {
      var p = pred[k[0]] || {}, sc = science[k[0]] || {}, mine = OBS[record.answers && record.answers[k[0]]] || '—';
      if (first && first[k[0]] && first[k[0]] !== (record.answers || {})[k[0]]) mine += ' <span class="small mute">(ilk kayıt: ' + (OBS[first[k[0]]] || '—') + ')</span>';
      var sci = k[0] === 'temp' ? (OBS[sc.value] || '—') : (sc.value ? (sc.value === 'yes' ? 'Var' : 'Yok') : '—');
      var end = { yes:'sonda var', no:'sonda yok', unsure:'sonda emin değil' };
      if (k[0] === 'precipitate' && record.answers && end[record.answers.solidEnd]) { mine += ' · ' + end[record.answers.solidEnd]; sci += ' · ' + end[sc.end]; }
      return { name:k[1], air:sc.relation === 'air', pred:PRED[p.choice] || '—', reason:p.reason || '', obs:mine, sci:sci, sciText:sc.text || '', same:sc.relation ? sc.relation === 'same' : (OBS[record.answers && record.answers[k[0]]] || '—') === sci };
    });
    var t = record.temperature || {}, rd = t.read || {}, t0 = rd.initial != null ? rd.initial : t.initial, t1 = rd.final != null ? rd.final : t.final;
    var draft = read('tepkime_arenasi_explanations_v1', {})[record.id] || null;
    var fb = draft ? safe(function() { return root.MebiExplanationFeedback.build(s); }, null) : null;
    var models = read('tepkime_arenasi_particle_models_v1', {}), saved = models[record.id] || {};
    var modelRecord = (c.model && c.model.record) || saved;
    var md = safe(function() { return root.MebiModel.data(s); }, null), label = {}, equilibrium = false;
    if (md) {
      md.species.forEach(function(p) { label[p.key || p.kind] = p.label; });
      equilibrium = md.species.some(function(p) { return p.role === 'reactant'; }) && !md.species.some(function(p) { return p.role === 'reactant' && root.MebiModel.amountAsked(p, md); }) &&
        md.species.some(function(p) { return p.role === 'reactant' && p.kind !== 'H2O'; });
    }
    var cols = { used:[], left:[], reactant:[], product:[], spectator:[], solvent:[], kept:[] }, A = (modelRecord && modelRecord.assignments) || {}, amounts = (modelRecord && modelRecord.amounts) || {};
    Object.keys(A).forEach(function(k) {
      var r = A[k], l = esc(label[k] || k);
      if (r === 'reactant') (amounts[k] === 'left' ? cols.left : amounts[k] === 'used' ? cols.used : cols.reactant).push(l);
      else if (PRODUCT[r]) cols.product.push(l + ' <small>(' + PRODUCT[r] + ')</small>');
      else if (r === 'catalyst' || r === 'unchanged') cols.kept.push(l);
      else if (cols[r]) cols[r].push(l);
    });
    var eq = (c.model && c.model.equationText) || '';
    var r1 = D.getReagent(pair[0]), r2 = D.getReagent(pair[1]);
    return {
      n:n, title:(r1 ? r1.f : c.r1) + ' + ' + (r2 ? r2.f : c.r2), amounts:amountText(r1, pair) + ' + ' + amountText(r2, pair),
      type:rx ? D.typeText(rx) : '', no:'#' + String((base.collection || []).indexOf(c) + 1).padStart(3, '0'), setup:setupText(pair, c), signs:signs, temp:t0 != null && t1 != null ? 'Termometre: ' + num(t0) + ' → ' + num(t1) + ' °C' : '',
      reflection:typeof entry.reflection === 'string' ? entry.reflection.trim() : '',
      change:draft ? ({ chemical:'Kimyasal değişim', physical:'Fiziksel değişim', unsure:'Henüz karar veremedim' }[draft.changeType] || '—') : '',
      fb:fb, explanationSaves:draft && draft.revisions ? draft.revisions.length : 0,
      self:c.selfAssessment || null, development:(c.model && c.model.development) || null, modelChange:c.modelChange || {},
      revised:record.revisions && record.revisions.length ? { count:record.revisions.length, reason:record.reviseReason || '', note:record.revisions[0].note || '' } : null,
      nonreaction:c.model && c.model.type === 'nonreaction-inventory' ? (c.model.record && c.model.record.reason) || c.eq || '' : null,
      cols:cols, equilibrium:equilibrium, hasModel:Object.keys(A).length > 0,
      eq:eq.replace(/\(\(/g, '(').replace(/\)\)/g, ')'), modelSaves:(saved.revisions || []).length
    };
  }
  // The condition is the one the experiment was done in (experimentAsDone sets it).
  function setupText(pair, c) {
    var D = root.MebiData, first = c.first || pair[0], s = D.experimentSetup(first, first === pair[0] ? pair[1] : pair[0]);
    return s ? (s.conditionLabel ? 'Koşul: ' + s.conditionLabel + ' · ' : '') + 'Aktarım: ' + s.items[1].f + ' → ' + s.items[0].f : '';
  }
  function amountText(r, pair) {
    if (!r) return '';
    var D = root.MebiData, St = root.MebiStoichiometry, a = D.initialAmount ? D.initialAmount(r) : {};
    var pr = St && St.profile ? safe(function() { return St.profile(pair[0], pair[1]); }, null) : null, M = pr && pr.conditionSpec && pr.conditionSpec.molarity && pr.conditionSpec.molarity[r.id];
    if (r.solid) return r.f + (a.solidGrams ? ' (' + Number(a.solidGrams).toFixed(3).replace('.', ',') + ' g)' : '');
    var m = M || a.molarity;
    return r.f + (a.solutionMl ? ' (' + Math.round(a.solutionMl) + ' mL · ' + Number(m).toFixed(2).replace('.', ',') + ' M)' : '');
  }

  // ---------- page
  function boxes() { return '<span class="sc" aria-label="0, 1 ya da 2 puan"><b>0</b><b>1</b><b>2</b></span>'; }
  // One table: the criterion, its three levels, the student's own self-assessment and the teacher's boxes.
  function rubricHTML(x) {
    var self = (x && x.self) || {};
    return '<h2>5 · Değerlendirme (0 · 1 · 2)</h2><table class="rub"><tr><th>Ölçüt</th>' + LEVELS.map(function(l, i) { return '<th>' + i + ' · ' + l + '</th>'; }).join('') + '<th style="width:13%">Öğrencinin öz değerlendirmesi</th><th style="width:15%">Öğretmen</th></tr>' +
      RUBRIC.map(function(r) {
        var s = self[r.key];
        return '<tr><th>' + r.name + '</th>' + r.levels.map(function(l) { return '<td>' + esc(l) + '</td>'; }).join('') +
          '<td>' + (s === 0 || s === 1 || s === 2 ? '<b>' + s + '</b> · ' + LEVELS[s] : '<span class="mute">—</span>') + '</td><td>' + boxes() + '</td></tr>';
      }).join('') + '<tr class="tot"><td colspan="5">Toplam</td><td>___ / 8</td></tr></table>' +
      '<p class="note">Serbest metin, uzunluğuna bakılarak doğru kabul edilmez. Sitenin dönütü yalnızca seçimleri karşılaştırır; puanı öğretmen verir.</p>';
  }
  function pageHTML(x, total, student) {
    var head = '<header class="rh"><div><h1>Tepkime Arenası · Deney Raporu</h1><p>Deney ' + x.n + ' / ' + total + ' · ' + esc(x.amounts) + '</p><p>Günlük kaydı ' + x.no + (x.setup ? ' · ' + esc(x.setup) : '') + '</p><p class="mute">' + esc(x.type) + '</p></div>' +
      '<div class="who"><p>Öğrenci: <span class="line">' + esc(student) + '</span></p><p>Sınıf / No: <span class="line short"></span></p><p>Tarih: ' + today() + '</p></div></header>';
    var signs = '<h2>1 · Tahmin, gözlem ve karşılaştırma</h2><table><tr><th>Belirti</th><th>Tahminim</th><th>Tahmin gerekçem</th><th>Gözlemim</th><th>Bilimsel gözlem</th><th></th></tr>' +
      x.signs.map(function(g) { return '<tr' + (g.same ? '' : ' class="diff"') + '><td>' + g.name + '</td><td>' + g.pred + '</td><td class="small">' + esc(g.reason) + '</td><td>' + g.obs + '</td><td>' + g.sci + '</td><td class="st">' + (g.same ? 'Aynı' : g.air ? 'Hava olabilir' : 'Farklı') + '</td></tr>'; }).join('') +
      '</table>' + (x.temp ? '<p class="note">' + esc(x.temp) + '</p>' : '') +
      (x.revised ? '<p class="note"><b>Gözlem düzeltildi</b> (ilk kayıt korundu) · ' + x.revised.count + ' düzeltme · gerekçe: ' + (x.revised.reason ? '“' + esc(x.revised.reason) + '”' : '<i>yazılmadı</i>') + ' · ilk not: “' + esc(x.revised.note) + '”</p>' : '');
    var d = x.signs.filter(function(g) { return !g.same; });
    var diff = '<h2>2 · Bilimsel gözlemden farklı çıkan belirtiler</h2>' + (d.length
      ? '<p>' + d.map(function(g) { return '<b>' + g.name + '</b>: gözlemim “' + g.obs + '”, bilimsel gözlem “' + g.sci + '”. <span class="small">' + esc(g.sciText) + '</span>'; }).join('<br>') + '</p>' +
        '<p class="refl"><span class="mute">Öğrencinin yansıtması:</span> ' + (x.reflection ? '“' + esc(x.reflection) + '”' : '<i class="mute">yazılmadı</i>') + '</p>'
      : '<p class="mute">Bütün belirtiler bilimsel gözlemle aynı.</p>');
    var expl = '<h2>3 · Açıklama ve sitenin dönütü</h2>';
    if (x.fb) {
      expl += '<p class="note">Değişim türü kararı: <b>' + x.change + '</b> · açıklama ' + x.explanationSaves + ' kez kaydedildi.</p>' +
        '<table class="ex"><tr><th style="width:17%">Bölüm</th><th>Öğrencinin cevabı</th><th style="width:20%">Sitenin dönütü</th></tr>' +
        x.fb.map(function(r) {
          return '<tr><td><b>' + esc(r.name) + '</b><br><span class="small mute">' + esc(r.q) + '</span></td><td>' + r.mine + '</td>' +
            '<td class="small"><span class="lv lv-' + esc(r.level || 'teacher') + '">' + (STATUS[r.level] || STATUS.teacher) + '</span></td></tr>';
        }).join('') + '</table>';
    } else expl += '<p class="mute">Bu deney için kaydedilmiş bir açıklama yok.</p>';
    var model = '<h2>4 · Tanecik modeli ve denklem</h2>';
    if (x.nonreaction !== null) model += '<p>Bu koşullarda belirgin tepkime gözlenmedi. <span class="mute">Öğrencinin gerekçesi:</span> “' + esc(x.nonreaction) + '”</p>';
    else if (x.hasModel) {
      var c = x.cols, cell = function(a) { return a.length ? a.join(', ') : '—'; };
      var react = x.equilibrium || (c.reactant.length && !c.used.length && !c.left.length)
        ? '<th colspan="2">Tepken' + (x.equilibrium ? ' <small class="mute">(dengede; sınırlayıcı sorulmaz)</small>' : '') + '</th>'
        : '<th>Sınırlayıcı tepken</th><th>Fazla olan tepken</th>';
      var reactCells = x.equilibrium || (c.reactant.length && !c.used.length && !c.left.length) ? '<td colspan="2">' + cell(c.used.concat(c.left, c.reactant)) + '</td>' : '<td>' + cell(c.used.concat(c.reactant)) + '</td><td>' + cell(c.left) + '</td>';
      model += '<table class="mt"><tr>' + react + '<th>Ürün</th><th>Seyirci iyon</th><th>Çözücü</th><th>Katalizör / değişmeyen</th></tr>' +
        '<tr>' + reactCells + '<td>' + cell(c.product) + '</td><td>' + cell(c.spectator) + '</td><td>' + cell(c.solvent) + '</td><td>' + cell(c.kept) + '</td></tr></table>' +
        '<p class="eq"><span class="mute">Denklem:</span> ' + (x.eq ? esc(x.eq) + ' <span class="small mute">· atom ve yük dengeli</span>' : '<i class="mute">kaydedilmedi</i>') +
        ' <span class="small mute">· model ' + x.modelSaves + ' kez kaydedildi</span></p>';
      if (x.development) {
        var said = function(t) { return t && t.trim() ? '“' + esc(t.trim()) + '”' : '<i class="mute">yazılmadı</i>'; };
        model += '<p class="dev"><b>Model geliştirme.</b> ' + (x.development.changes.length ? '<span class="mute">İlk modelden değişen kartlar:</span> ' + esc(x.development.changes.join('; ')) : 'İlk model karşılaştırmada uyumlu çıktı.') +
          '<br><span class="mute">Öğrenci neyi değiştirdi:</span> ' + said(x.modelChange.what) + '<br><span class="mute">Gerekçesi:</span> ' + said(x.modelChange.why) + '</p>';
      }
    } else model += '<p class="mute">Bu deney için kaydedilmiş bir tanecik modeli yok.</p>';
    return '<section class="sheet">' + head + signs + diff + expl + model + rubricHTML(x) +
      '<p class="foot"><span>Öğretmen notu: <span class="line long"></span></span><span>İmza: <span class="line short"></span></span></p></section>';
  }
  var CSS = '@page{size:A4;margin:10mm 12mm}*{box-sizing:border-box}:where(.sheet) p{margin:2px 0}body{margin:0;font:10.5pt/1.4 "Plus Jakarta Sans",system-ui,sans-serif;color:#0f172a;background:#e5e7eb}' +
    '.sheet{width:210mm;min-height:297mm;margin:16px auto;padding:12mm;background:#fff;box-shadow:0 4px 18px rgba(0,0,0,.12)}' +
    '@media print{body{background:#fff}.sheet{margin:0;box-shadow:none;width:auto;min-height:0;padding:0;break-after:page;zoom:.94}.sheet:last-of-type{break-after:auto}.tool{display:none}}' +
    '.rh{display:flex;justify-content:space-between;gap:16px;border-bottom:2px solid #0f172a;padding-bottom:6px;margin-bottom:8px}.rh h1{margin:0;font-size:15pt}.rh p{margin:1px 0;font-size:9.5pt}.who{text-align:right}' +
    '.line{display:inline-block;min-width:44mm;border-bottom:1px solid #64748b;min-height:1.2em;padding:0 2px;text-align:left;vertical-align:bottom;font-weight:600}.line.short{min-width:22mm}.line.long{min-width:90mm}' +
    'h2{font-size:10pt;letter-spacing:.04em;text-transform:uppercase;margin:10px 0 4px;padding-bottom:2px;border-bottom:1px solid #cbd5e1}h3{font-size:9.5pt;margin:10px 0 3px}' +
    'table{width:100%;border-collapse:collapse;font-size:9pt}th,td{border:1px solid #cbd5e1;padding:3px 6px;text-align:left;vertical-align:top}th{background:#f1f5f9;font-weight:700}' +
    'tr.diff td{background:#fff7ed}.st{font-weight:700;white-space:nowrap}tr.diff .st{color:#b45309}.small{font-size:8.5pt}.mute{color:#64748b}.note{margin:3px 0;font-size:8.5pt;color:#475569}' +
    '.refl{margin:4px 0}.sc{display:inline-flex;gap:3px}.sc b{display:inline-grid;place-items:center;width:18px;height:18px;border:1.4px solid #0f172a;border-radius:4px;font-size:8.5pt}' +
    '.tot td{text-align:right;font-weight:700}.lv{font-weight:700}.lv-same{color:#0f766e}.lv-partial,.lv-different{color:#b45309}.lv-teacher{color:#64748b}' +
    '.fb-chip{display:inline-block;border:1px solid #cbd5e1;border-radius:99px;padding:0 6px;margin:1px 2px;font-size:8.5pt}.fb-chip.is-changed{border-color:#0f766e;color:#0f766e}' +
    '.eq{margin:4px 0;font-size:10pt}.dev{margin:4px 0;font-size:9pt}.rub td{font-size:8.5pt}.foot{display:flex;justify-content:space-between;margin-top:14px;font-size:9.5pt}' +
    '.tool{position:sticky;top:0;z-index:5;display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:center;padding:10px;background:#0f766e;color:#fff;font:600 13px system-ui}' +
    '.tool button{font:700 13px system-ui;border:0;border-radius:8px;padding:7px 14px;background:#fff;color:#0f766e;cursor:pointer}';
  function build(indices, student) {
    var collection = (root.TepkimeArenasi && root.TepkimeArenasi.state.collection) || read('tepkime_arenasi_collection', []);
    var list = (indices || []).map(function(i) { return collection[i]; }).filter(function(c) { return c && observationOf(c); });
    var pages = list.map(function(c, k) { return experimentAsDone(c, k + 1); });
    return '<!DOCTYPE html><html lang="tr"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Deney raporu' + (student ? ' · ' + esc(student) : '') + '</title>' +
      // The report tab is written from about:blank, so the site's own font file gets an absolute address.
      '<link href="' + esc(new URL('css/00-temel/yazi-tipleri.css', root.document.baseURI).href) + '" rel="stylesheet">' +
      '<style>' + CSS + '</style></head><body>' +
      '<div class="tool">Yazdır penceresinde “PDF olarak kaydet” seçersen dosya olur. <button type="button" onclick="window.print()">Yazdır / PDF</button></div>' +
      pages.map(function(x) { return pageHTML(x, pages.length, student || ''); }).join('') + '</body></html>';
  }
  // Opens the report in a new tab (a click is needed, so pop-up blockers allow it).
  function open(indices, student) {
    if (student != null) saveName(student);
    var w = root.open('', '_blank');
    if (!w) return false;
    w.document.open(); w.document.write(build(indices, student != null ? student : savedName())); w.document.close();
    return true;
  }
  root.MebiTeacherReport = { RUBRIC:RUBRIC, MODEL_CRITERION:MODEL_CRITERION, available:available, build:build, open:open, savedName:savedName };
})(window);
