/* Job 6 · A: after the explanation is saved the student sees, per criterion of the teacher's key
   (Kanıt · Tanecik · Gerekçe), their own answer, the scientific explanation and a feedback sentence.
   Kanıt and Tanecik are choices, so they are compared with the scientific key (the observation key and
   the particle roles of the model); nothing is searched for in the written text. The written Gerekçe is
   never judged here (report: "Açık uçlu metin, yalnız sözcük içerdiği için doğru kabul edilmemelidir");
   it gets a guiding question and is left to the teacher. No score or total is shown. */
(function(window) {
  'use strict';
  var SIGN = { gas:'kabarcık', precipitate:'katı oluşumu', color:'renk değişimi', temp:'sıcaklık değişimi' };
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function(c) { return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]; }); }
  function list(items) { return items.length < 2 ? items.join('') : items.slice(0, -1).join(', ') + ' ve ' + items[items.length - 1]; }
  function capital(t) { return t ? t.charAt(0).toLocaleUpperCase('tr-TR') + t.slice(1) : t; }
  function E() { return window.MebiExplanation; }
  function signName(state, key) { return key === 'precipitate' && state.activeReaction && state.activeReaction.solidLabel ? 'yeni katı oluşumu' : SIGN[key]; }

  // The observable signs of the scientific key that count as evidence (temperature only when noticeable).
  function scienceSigns(state) {
    var rows = window.MebiObservation.scienceKeyRows(state, state.observation.record);
    return rows.filter(function(r) { return r.value === 'yes' || r.value === 'up' || r.value === 'down'; });
  }
  // Teacher review (Belirti, kanıt ve gerekçe): the number of findings is not measured. One valid sign of a new
  // substance is enough; a sign the student did not record is only offered for another look; temperature alone is
  // never expected as evidence (dissolving and dilution change it too).
  function evidenceLink(state) {
    var words = state.activeReaction && state.activeReaction.evidenceWords;
    if (words && words.link) return words.link;
    var changed = E().particles(state).filter(function(p) { return p.role === 'reactant'; }).map(function(p) { return p.label; });
    var made = (window.MebiModel.productParticles ? window.MebiModel.productParticles(state) : []).map(function(p) { return p.label; });
    if (!changed.length) return '';
    return list(changed) + (changed.length > 1 ? ' taneciklerinin tepkimeye girip ' : ' taneciğinin tepkimeye girip ') + (made.length ? list(made) : 'yeni türler') + ' oluşturmasıyla';
  }
  function evidenceRow(state, draft) {
    var rx = state.activeReaction || {}, answers = (state.observation.record && state.observation.record.answers) || {};
    var rows = scienceSigns(state), sci = rows.map(function(r) { return r.key; }), sciChem = sci.filter(function(k) { return k !== 'temp'; });
    var labels = {}; E().evidenceOptions(state).forEach(function(o) { labels[o[0]] = o[1]; });
    var picks = draft.picks.filter(function(k) { return labels[k]; });
    var real = picks.filter(function(k) { return k !== 'none'; });
    var same = real.filter(function(k) { return sci.indexOf(k) > -1; }), extra = real.filter(function(k) { return sci.indexOf(k) < 0; });
    // Bubbles seen while pouring may be air; that is not a wrong observation, only not evidence of a gas.
    var airBubble = extra.indexOf('gas') > -1;
    if (airBubble) { extra = extra.filter(function(k) { return k !== 'gas'; }); real = real.filter(function(k) { return k !== 'gas'; }); }
    var good = same.filter(function(k) { return k !== 'temp'; });
    var all = window.MebiObservation.scienceKeyRows(state, state.observation.record);
    var absent = all.filter(function(r) { return sci.indexOf(r.key) < 0 && r.key !== 'temp'; }).map(function(r) { return signName(state, r.key); });
    var science = rows.length ? rows.map(function(r) { return r.text; }).join(' ') + (absent.length ? ' ' + capital(list(absent)) + ' gözlenmez.' : '')
      : 'Bu deneyde kabarcık, katı, renk ya da belirgin sıcaklık değişimi gözlenmez.';
    var tempRow = rows.filter(function(r) { return r.key === 'temp'; })[0], tempDown = tempRow ? tempRow.value === 'down' : answers.temp === 'down';
    var tempWord = tempDown ? 'Sıcaklık azalması' : 'Sıcaklık artışı';
    var words = rx.evidenceWords || {};
    var seen = { gas:'kabarcık oluşumunu', precipitate:rx.solidTransient ? 'geçici katı oluşumunu' : 'yeni katı oluşumunu', color:'renk değişimini', temp:tempDown ? 'sıcaklık azalmasını' : 'sıcaklık artışını' };
    var look = { gas:'kabarcık', precipitate:rx.solidTransient ? 'geçici katı' : 'yeni katı', color:'renk', temp:'sıcaklık' };
    function noticed(keys) {
      if (keys.length === 1 && words[keys[0]]) return words[keys[0]] + ' doğru gözledin.';
      return capital(list(keys.map(function(k) { return seen[k]; }))) + ' doğru gözledin.';
    }
    // Signs of the experiment that the student's own record does not have.
    function again(keys) { return keys.length ? ' ' + capital(list(keys.map(function(k) { return look[k]; }))) + ' gözlemini yeniden inceleyebilirsin.' : ''; }
    var unseen = sciChem.filter(function(k) { return answers[k] !== 'yes'; }), left = sciChem.filter(function(k) { return answers[k] === 'yes' && real.indexOf(k) < 0; });
    var wrong = extra.length ? ' ' + capital(list(extra.map(function(k) { return signName(state, k); }))) + ' bu deneyde gözlenmez.' : '';
    var link = evidenceLink(state), level, text;
    if (good.length) {
      level = extra.length ? 'partial' : 'same';
      text = noticed(good) + (link ? ' Bu ' + (good.length > 1 ? 'bulgular' : 'bulgu') + ', ' + link + ' ilişkilendirilebilir.' : '') + wrong + again(unseen);
    } else if (sciChem.length) {
      level = same.length ? 'partial' : 'different';
      text = (same.length ? noticed(same) : '') + wrong +
        (left.length ? ' Kaydındaki ' + list(left.map(function(k) { return signName(state, k); })) + ' bulgusunun değişen taneciklerle ilişkisini düşün.' : '') + again(unseen);
    } else {
      var tempMissed = !!tempRow && answers.temp !== tempRow.value;
      level = extra.length ? 'different' : tempMissed ? 'partial' : 'same';
      text = (same.length ? noticed(same) : !real.length && !tempMissed ? 'Belirgin bir belirti görmediğini doğru kaydettin.' : '') + wrong + (tempMissed ? again(['temp']) : '') +
        ' Değişimin türüne karar vermek için tanecik modeline bak.';
    }
    if (airBubble) { if (level === 'same') level = 'partial'; text += ' Gördüğün kabarcıklar dökerken karışan havadan gelebilir; tek başına yeni gaz kanıtı değildir.'; }
    // The colour of a new solid is the solid's colour, not the solution's (report, AgNO₃–KI example).
    if (sci.indexOf('color') > -1 && sci.indexOf('precipitate') > -1 && /katının rengi/.test(science) && real.indexOf('color') > -1) text += ' Renk değişimi çözeltide değil, katıda.';
    if (tempRow || real.indexOf('temp') > -1) text += ' ' + tempWord + ' tek başına kimyasal tepkimenin kanıtı değildir.';
    return { key:'evidence', name:'Kanıt', q:'Ne gözledim?', level:level, text:text.trim(), science:science,
      mine:picks.length ? picks.map(function(k) { return '<span class="fb-chip">' + esc(labels[k]) + '</span>'; }).join('') : '<em>Seçim yok</em>',
      why:'Kaç bulgu seçtiğine değil, seçtiğin bulgunun değişen taneciklerle ilişkisine bakılır.' };
  }
  function particleRow(state, draft) {
    var parts = E().particles(state), changedOk = [], keptOk = [], wrong = [];
    parts.forEach(function(p) {
      var truth = p.role === 'reactant' ? 'changed' : 'kept', mine = draft.particles[p.key];
      if (mine === truth) (truth === 'changed' ? changedOk : keptOk).push(p); else wrong.push({ p:p, truth:truth });
    });
    var changed = parts.filter(function(p) { return p.role === 'reactant'; }), kept = parts.filter(function(p) { return p.role !== 'reactant'; });
    var products = window.MebiModel.productParticles ? window.MebiModel.productParticles(state) : [];
    var labels = function(arr) { return list(arr.map(function(p) { return p.label; })); };
    var science = (changed.length ? 'Değişen: <b>' + esc(labels(changed)) + '</b>' + (products.length ? ' (' + esc(list(products.map(function(p) { return p.label; }))) + ' oluştu)' : '') + '.' : '') +
      (kept.length ? ' Değişmeyen: <b>' + esc(labels(kept)) + '</b>' + (kept.some(function(p) { return p.role === 'spectator'; }) ? ' (çözeltide kalır)' : '') + '.' : '') +
      (state.activeReaction && state.activeReaction.particleNote ? ' ' + esc(state.activeReaction.particleNote) : '');
    var level = !wrong.length ? 'same' : wrong.length < parts.length ? 'partial' : 'different';
    var hint = wrong.map(function(w) {
      var p = w.p;
      // Only charged particles are called ions (CaCO₃, H₂O₂ and NH₃ are not).
      if (w.truth === 'changed') return p.label + (/[⁺⁻]$/.test(p.label) ? ' iyonuna' : ' taneciğine') + ' yeniden bak: ' + (p.partial ? 'bir bölümü artsa da' : 'oluşan maddede yer alıyor mu, yoksa') + (p.partial ? ' tepkimeye girdi mi?' : ' değişmeden mi kalıyor?');
      if (p.role === 'catalyst') return p.label + ' tepkimeyi hızlandırıp sonunda aynen kalıyor mu?';
      return p.label + ' net tepkimede yer alıyor mu, yoksa çözeltide değişmeden mi kalıyor?';
    });
    var right = changedOk.concat(keptOk);
    var text = level === 'same' ? capital(labels(changed)) + ' değişti, ' + labels(kept) + ' değişmeden kaldı; türleri doğru ayırdın.'
      : level === 'partial' ? labels(right) + ' için doğru karar verdin. ' + hint.join(' ')
      : 'Değişen ve değişmeden kalan türleri tanecik modelinden yeniden incele. ' + hint[0];
    if (level === 'same' && !kept.length) text = capital(labels(changed)) + ' tepkimeye girdi; türleri doğru belirledin.';
    return { key:'particles', name:'Tanecik', q:'Değişen ve kalan türler', level:level, text:text, science:science,
      mine:parts.map(function(p) { var v = draft.particles[p.key]; return '<span class="fb-chip ' + (v === 'changed' ? 'is-changed' : 'is-kept') + '">' + esc(p.label) + ' ' + (v === 'changed' ? 'değişti' : 'değişmedi') + '</span>'; }).join(''),
      why:'Değişti / Değişmedi seçimlerin modeldeki rollerle karşılaştırıldı.', wrongCount:wrong.length };
  }
  function reasonRow(state, draft) {
    var parts = E().particles(state), changed = parts.filter(function(p) { return p.role === 'reactant'; });
    var products = window.MebiModel.productParticles ? window.MebiModel.productParticles(state) : [];
    // The observed signs in an observer's words: "sarı çökelti", "gaz kabarcıkları", "sıcaklık artışı".
    var signs = scienceSigns(state).map(function(r) {
      if (r.key === 'precipitate') return r.look.toLocaleLowerCase('tr-TR');
      if (r.key === 'gas') return 'gaz kabarcıkları';
      if (r.key === 'temp') return r.value === 'up' ? 'sıcaklık artışı' : 'sıcaklık azalması';
      return 'renk değişimi';
    });
    var link = changed.length ? list(changed.map(function(p) { return p.label; })) + ' tepkimeye girip ' + (products.length ? list(products.map(function(p) { return p.label; })) + ' oluşturdu' : 'yeni türler oluşturdu') : 'tanecikler yeniden düzenlendi';
    // Gas, a new solid or a colour change show a new substance; temperature alone does not (data.js rule).
    var strong = scienceSigns(state).filter(function(r) { return r.key !== 'temp'; }).length;
    var hasTemp = scienceSigns(state).some(function(r) { return r.key === 'temp'; });
    // A colour that is only the new solid's colour is already in "sarı çökelti".
    var where = window.MebiData.colorWhere ? window.MebiData.colorWhere(state.activeReaction) : [];
    var solidColourOnly = where.indexOf('precipitate') > -1 && where.indexOf('solution') < 0;
    var strongSigns = signs.filter(function(s) { return !/^sıcaklık/.test(s) && !(solidColourOnly && s === 'renk değişimi'); });
    var science = strong ? capital(list(strongSigns)) + ' yeni bir madde oluştuğunu gösteriyor: ' + link + '. Bu yüzden değişim kimyasaldır.'
      : (hasTemp ? 'Sıcaklık değişimi tek başına yeni madde kanıtı değildir. ' : 'Gözle görülür bir belirti yok. ') +
        // Teacher review: a pair may carry its own student-level explanation (H₂O₂ + OH⁻ ⇌ HO₂⁻ + H₂O).
        (state.activeReaction && state.activeReaction.scienceExplanation ? esc(state.activeReaction.scienceExplanation) + ' Yeni bir tür oluştuğu için değişim kimyasaldır.' : 'Tanecik modeline göre ' + link + '; yeni madde oluştuğu için değişim kimyasaldır.');
    signs = strongSigns.length ? strongSigns : signs;
    // The guiding question names the student's own chosen finding, not one they did not record.
    var own = { gas:'kabarcık oluşumu', precipitate:'katı oluşumu', color:'renk değişimi' }, sciKeys = scienceSigns(state).map(function(r) { return r.key; });
    var first = ['gas', 'precipitate', 'color'].filter(function(k) { return draft.picks.indexOf(k) > -1 && sciKeys.indexOf(k) > -1; }).map(function(k) { return own[k]; })[0];
    return { key:'reason', name:'Gerekçe', q:'Kanıt ↔ dönüşüm bağı', level:'teacher', science:science,
      text:'Yazdığın metin otomatik değerlendirilmez. Kendine sor: gerekçen, ' + (first ? first + ' kanıtını' : 'kanıtını') + ' değişen taneciklere bağlıyor mu?',
      mine:'“' + esc(window.MebiExplanation.plainText(draft.html)) + '”', why:'Bu bölümü öğretmenin değerlendirir.' };
  }
  function build(state) {
    var draft = E().get(state);
    return [evidenceRow(state, draft), particleRow(state, draft), reasonRow(state, draft)];
  }
  // Saved with the revision for the teacher report (job 8): levels only, never shown as a score.
  function levels(state) { var r = build(state); return { evidence:r[0].level, particles:r[1].level }; }
  var STATUS = { same:['is-same', '= Bilimsel açıklamayla uyumlu'], partial:['is-diff', '≠ Kısmen farklı'], different:['is-diff', '≠ Farklı'], teacher:['is-teacher', '◌ Öğretmenin değerlendirir'] };
  function html(state) {
    var rows = build(state), rx = state.activeReaction, D = window.MebiData, a = D.getReagent(state.selectedSlot1), b = D.getReagent(state.selectedSlot2);
    return '<div class="exp-fb-backdrop" data-exp-fb-backdrop>' +
      '<section class="exp-fb" role="dialog" aria-modal="true" aria-labelledby="expFbTitle">' +
        '<header class="exp-fb-head"><span class="exp-fb-badge">4. Açıkla</span><h2 id="expFbTitle" tabindex="-1">Açıklaman kaydedildi · Bilimsel açıklama ve dönüt</h2>' +
          '<span class="exp-fb-pair">' + esc((a ? a.f : '') + ' + ' + (b ? b.f : '')) + '</span></header>' +
        '<div class="exp-fb-body"><div class="exp-fb-grid" role="table" aria-label="Açıklama dönütü">' +
          '<div class="exp-fb-h" role="columnheader">Ölçüt</div><div class="exp-fb-h" role="columnheader">Benim açıklamam</div><div class="exp-fb-h" role="columnheader">Bilimsel açıklama</div><div class="exp-fb-h" role="columnheader">Dönüt</div>' +
          rows.map(function(r) {
            var s = STATUS[r.level];
            return '<div class="exp-fb-crit" role="rowheader" data-fb-row="' + r.key + '"><b>' + r.name + '</b><small>' + esc(r.q) + '</small></div>' +
              '<div class="exp-fb-mine" role="cell">' + r.mine + '</div>' +
              '<div class="exp-fb-sci" role="cell">' + (r.key === 'particles' ? r.science : esc(r.science)) + '</div>' +
              '<div class="exp-fb-note" role="cell" data-fb-level="' + r.level + '"><span class="exp-fb-status ' + s[0] + '">' + s[1] + '</span><span>' + esc(r.text) + '</span><small>' + esc(r.why) + '</small></div>';
          }).join('') +
        '</div><p class="exp-fb-foot-note">Puan ya da toplam gösterilmez. Kanıt ve Tanecik dönütü seçimlerinden gelir; Gerekçe metnini öğretmenin değerlendirir.</p></div>' +
        '<footer class="exp-fb-foot"><button type="button" class="mebi-btn mebi-btn-secondary mebi-btn-sm" data-action="closeExplanationFeedback">Açıklamamı Düzenle</button>' +
          '<span class="exp-fb-actions"><button type="button" class="mebi-btn mebi-btn-secondary mebi-btn-sm" data-action="feedbackToReasons">Gözlemlerin Nedenleri</button>' +
          '<button type="button" class="mebi-btn mebi-btn-primary mebi-btn-sm" data-action="toModel">Model Aşamasına Geç →</button></span></footer>' +
      '</section></div>';
  }
  window.MebiExplanationFeedback = { build:build, levels:levels, html:html };
})(window);
