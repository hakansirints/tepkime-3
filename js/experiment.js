/* Shared transfer timeline and explicit educational starting quantities. */
(function(window) {
  'use strict';
  var serial = 0;
  // Solid transfer starts at this shared tilt phase.
  var SOLID_FLOW_START = 0.58;
  var DEFAULTS = window.MebiData.experimentDefaults;
  var initialAmount = window.MebiData.initialAmount;
  // Retire the old preference so previously hidden reminders also return.
  try { window.localStorage.removeItem('mebi_hide_safety_warning'); } catch (e) {}
  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
  function ease(p) { return 0.5 - Math.cos(clamp(p, 0, 1) * Math.PI) / 2; }
  function reset(state) {
    state.experiment = { run:++serial, transfer:0, path:0, target:0, mode:'idle', elapsed:0,
      flow:0, safetyAccepted:false, safetyOpen:false,
      safetyChecks:[false, false, false, false],
      pending:null, completionNotified:false,
      reading:{ initial:null, final:null, draft:{ initial:'', final:'' }, tries:{ initial:0, final:0 }, error:{ initial:'', final:'' } } };
    return state.experiment;
  }
  function get(state) { return state.experiment || reset(state, false); }
  /* Job 4 (teacher review): the student reads the thermometer. The initial value is read before
   * pouring (the pour stays closed until then), the final value at the bench once the change has
   * stopped. A reading within 0,1 °C (one display digit) of the display is accepted and kept as typed;
   * a wrong reading is never corrected with the right value, the student is asked to look again. */
  function reading(state) {
    var e = get(state);
    if (!e.reading) e.reading = { initial:null, final:null, draft:{ initial:'', final:'' }, tries:{ initial:0, final:0 }, error:{ initial:'', final:'' } };
    return e.reading;
  }
  function parseReading(text) {
    var s = String(text == null ? '' : text).trim().replace(/\s*°?\s*C?$/i, '').replace(',', '.');
    if (!/^[-+]?\d{1,3}(\.\d{0,2})?$/.test(s)) return NaN;
    return Number(s);
  }
  function displayed(state, which) {
    var rx = state.activeReaction || {};
    return Math.round(Number(which === 'initial' ? rx.tempInit : state.currentTemp) * 10) / 10;
  }
  function readingOpen(state, which) {
    if (state.screen !== 'lab' || !state.activeReaction) return false;
    if (which === 'initial') return state.labStep === 'ready' && !(get(state).transfer > 0) && get(state).mode === 'idle';
    return state.labStep === 'observed' && state.poured && !!reading(state).initial;
  }
  function needsInitialReading(state) { return !reading(state).initial; }
  function needsFinalReading(state) { return state.labStep === 'observed' && state.poured && !reading(state).final; }
  function setReadingDraft(state, which, text) {
    if (which !== 'initial' && which !== 'final') return false;
    var r = reading(state); r.draft[which] = String(text == null ? '' : text).slice(0, 8); r.error[which] = ''; return true;
  }
  function submitReading(state, which, text) {
    if ((which !== 'initial' && which !== 'final') || !readingOpen(state, which)) return false;
    var r = reading(state), T = window.MebiData.temperature || {}, tol = T.readingTolerance || 0.1;
    if (text != null) r.draft[which] = String(text).slice(0, 8);
    var value = parseReading(r.draft[which]);
    if (!isFinite(value)) { r.error[which] = 'Termometredeki değeri sayı olarak yaz (örn. 21,5).'; return false; }
    r.tries[which]++;
    if (Math.abs(value - displayed(state, which)) > tol + 1e-9) {
      r.error[which] = 'Göstergeye yeniden bak: yazdığın değer termometreden ' + number(tol,1) + ' °C’den fazla farklı.' +
        (r.tries[which] >= 3 ? ' İpucu: Göstergeyi büyütmek için sağ alttaki + düğmesini kullanabilirsin.' : '');
      return false;
    }
    r[which] = { value:Math.round(value * 10) / 10, display:displayed(state, which), tries:r.tries[which], at:new Date().toISOString() };
    r.error[which] = ''; r.draft[which] = '';
    return true;
  }
  function readingHTML(state, which) {
    var r = reading(state), done = r[which], err = r.error[which];
    var label = which === 'initial' ? 'İlk sıcaklık' : 'Son sıcaklık';
    if (done) return '';
    var id = 'tempRead-' + which;
    return '<form class="temp-read nt-form' + (err ? ' has-error' : '') + '" data-temp-read="' + which + '" novalidate>' +
      '<div class="nt-main"><span class="temp-read-lcd" aria-hidden="true"><canvas width="512" height="282"></canvas><small>Canlı</small></span>' +
      '<div class="nt-in"><label class="nt-lb" for="' + id + '"><small>' + (which === 'initial' ? '1/2' : '2/2') + '</small><span>' + label + '</span></label><span class="nt-sep" aria-hidden="true"></span>' +
        '<input id="' + id + '" type="text" inputmode="decimal" autocomplete="off" maxlength="6" placeholder="00,0" value="' + esc(r.draft[which]) + '" data-temp-input="' + which + '" aria-label="' + label + ' (°C)" aria-describedby="' + id + '-msg"' + (err ? ' aria-invalid="true"' : '') + '><i aria-hidden="true">°C</i>' +
        '<button type="submit" class="temp-read-save nt-save" title="Kaydet" aria-label="Sıcaklığı kaydet"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5.5 12.5 4.2 4.2 8.8-9.2"/></svg></button></div></div>' +
      '<p class="temp-read-msg nt-err" id="' + id + '-msg" role="' + (err ? 'alert' : 'status') + '">' + esc(err) + '</p>' +
      '<p class="nt-help">Termometredeki değeri oku, yaz ve ✓ ile kaydet.</p></form>';
  }
  function wireReadings(state) {
    document.querySelectorAll('form[data-temp-read]').forEach(function(form) {
      var which = form.dataset.tempRead, input = form.querySelector('input');
      if (input) input.addEventListener('input', function() { setReadingDraft(state, which, input.value); form.classList.remove('has-error'); input.removeAttribute('aria-invalid'); var m = form.querySelector('.temp-read-msg'); if (m) m.textContent = ''; });
      // Kutuya dokununca kamera termometreye yaklaşır; kutudan çıkınca ya da kaydedince adımın görünümüne döner.
      if (input) { input.addEventListener('focus', function() { if (window.LabScene && window.LabScene.okumaOdagi) window.LabScene.okumaOdagi(true); }); input.addEventListener('blur', function() { if (window.LabScene && window.LabScene.okumaOdagi) window.LabScene.okumaOdagi(false); }); }
      form.addEventListener('submit', function(event) { event.preventDefault(); if (window.TepkimeArenasi) window.TepkimeArenasi.dispatch('submitTemperatureReading', which + ':' + (input ? input.value : '')); });
    });
  }
  // Four general reminders, plus one for this pair when it has a specific hazard (lead, chlorine).
  function safetyNotice(state) { return window.MebiData.safetyNotice(state.selectedSlot1, state.selectedSlot2); }
  function safetyCount(state) { return safetyNotice(state) ? 5 : 4; }
  function safetyChecks(state) {
    var e = get(state), n = safetyCount(state);
    if (!Array.isArray(e.safetyChecks) || e.safetyChecks.length !== n) e.safetyChecks = new Array(n).fill(false);
    return e.safetyChecks;
  }
  function allSafetyChecked(state) {
    return safetyChecks(state).every(Boolean);
  }
  function toggleSafetyItem(state, index) {
    var e = get(state), idx = Number(index), checks = safetyChecks(state);
    if (!e.safetyOpen || isNaN(idx) || idx < 0 || idx >= checks.length) return false;
    checks[idx] = !checks[idx];
    return true;
  }
  function toggleAllSafetyItems(state) {
    var e = get(state);
    if (!e.safetyOpen) return false;
    e.safetyChecks = new Array(safetyCount(state)).fill(!allSafetyChecked(state));
    return true;
  }
  // These are the original laboratory's approach, tilt and return keyframes.
  function sample(path, solid) {
    path = clamp(Number(path) || 0, 0, 1);
    var lift = ease(path / 0.22), returning = ease((path - 0.80) / 0.20);
    var tiltFraction = clamp((path - 0.22) / 0.58, 0, 1);
    var start = solid ? SOLID_FLOW_START : 0.22, endAngle = solid ? 1.95 : 1.32;
    var fraction = clamp((path - start) / (0.80 - start), 0, 1);
    return { path:path, lift:lift, returning:returning, fraction:fraction,
      angle:path < 0.22 ? lift * 0.80 : path < 0.80 ? 0.80 + (endAngle - 0.80) * ease(tiltFraction) : endAngle * (1 - returning) };
  }
  function allowed(state) { return state.screen === 'lab' && state.labStep === 'ready'; }
  function request(state, kind) {
    if (!allowed(state)) return false;
    var e = get(state);
    if (e.mode !== 'idle' || e.transfer >= 1) return false;
    if (needsInitialReading(state)) { reading(state).error.initial = reading(state).error.initial || 'Önce termometredeki ilk değeri oku ve kaydet.'; return false; }
    if (e.safetyAccepted) return true;
    e.safetyOpen = true; e.pending = kind;
    safetyChecks(state);
    return false;
  }
  function accept(state) {
    var e = get(state);
    if (!allSafetyChecked(state)) return null;
    var pending = e.pending;
    e.safetyAccepted = true; e.safetyOpen = false; e.pending = null;
    return pending;
  }
  function startManual(state) {
    var e = get(state);
    if (!allowed(state) || needsInitialReading(state) || !e.safetyAccepted || e.safetyOpen || e.mode !== 'idle' || e.transfer >= 1) return false;
    e.mode = 'manual'; e.path = e.target = 0; e.flow = 0;
    return true;
  }
  function scrub(state, path) {
    var e = get(state);
    if (e.mode === 'manual') e.target = clamp(Number(path) || 0, 0, 0.80);
  }
  function release(state) {
    var e = get(state);
    if (e.mode !== 'manual') return;
    e.mode = 'returning'; e.returnFrom = e.path; e.elapsed = 0; e.flow = 0;
  }
  function startAuto(state) {
    var e = get(state);
    if (!allowed(state) || needsInitialReading(state) || !e.safetyAccepted || e.safetyOpen || e.mode !== 'idle' || e.transfer >= 1) return false;
    e.mode = 'auto'; e.elapsed = 0; e.path = 0; e.autoFrom = e.transfer; e.flow = 0;
    return true;
  }
  function park(state) {
    var e = get(state);
    e.mode = 'idle'; e.path = e.target = 0; e.flow = 0;
  }
  function advance(state, dt, reduced) {
    var e = get(state);
    dt = clamp(Number(dt) || 0, 0, 0.10);
    var reagent = window.MebiData.getReagent(state.selectedSlot2), solid = !!(reagent && reagent.solid);
    var flowStart = solid ? SOLID_FLOW_START : 0.22;
    e.flow = 0;
    if (e.mode === 'auto') {
      var duration = reduced ? 0.16 : 5;
      e.elapsed += dt; e.path = clamp(e.elapsed / duration, 0, 1);
      var amount = e.autoFrom + (1 - e.autoFrom) * sample(e.path, solid).fraction;
      e.flow = dt > 0 ? Math.max(0, amount - e.transfer) / dt : 0;
      e.transfer = Math.max(e.transfer, amount);
      if (e.path >= 1) { e.transfer = 1; e.mode = 'idle'; e.path = 0; e.flow = 0; }
    } else if (e.mode === 'manual') {
      e.path += (e.target - e.path) * (reduced ? 1 : 1 - Math.exp(-dt * 15));
      if (Math.abs(e.path - e.target) < 0.0001) e.path = e.target;
      if (e.path > flowStart && e.transfer < 1) {
        var tilt = clamp((e.path - flowStart) / (0.80 - flowStart), 0, 1);
        e.flow = 0.04 + 0.46 * tilt * tilt;
        e.transfer = Math.min(1, e.transfer + e.flow * dt);
        if (e.transfer >= 0.9999) e.transfer = 1;
      }
    } else if (e.mode === 'returning') {
      e.elapsed += dt;
      var t = clamp(e.elapsed / (reduced ? 0.12 : 0.65), 0, 1);
      e.path = e.returnFrom * (1 - ease(t));
      if (t >= 1) { e.path = 0; e.mode = 'idle'; }
    }
    if (e.transfer >= 1 && e.mode === 'idle' && !e.completionNotified) {
      e.completionNotified = true; return true;
    }
    return false;
  }
  function quantities(state) {
    var a = window.MebiData.getReagent(state.selectedSlot1), b = window.MebiData.getReagent(state.selectedSlot2);
    // Amounts follow the pair's chosen virtual condition (e.g. 0,50 M NH₃ for "Fazla NH₃").
    var amounts = [initialAmount(a,b),initialAmount(b,a)], f = get(state).transfer, v1 = amounts[0].solutionMl;
    var v2 = amounts[1].solutionMl, volume = v1 + v2 * f, m1 = amounts[0].solidGrams, m2 = amounts[1].solidGrams;
    var c1 = amounts[0].molarity, c2 = amounts[1].molarity;
    return { initialMl:v1, initialGrams:m1, volume:volume, remainingMl:v2 * (1 - f), remainingGrams:m2 * (1 - f),
      inputGrams:m1 + m2 * f, molarity1:c1, molarity2:c2,
      concentration1:volume && v1 ? c1 * v1 / volume : null,
      concentration2:volume && v2 ? c2 * v2 * f / volume : null,
      sourceConcentration:v2 && f < 1 ? c2 : null,
      transferredMl:v2 * f, transferredGrams:m2 * f };
  }
  // Replay owns a presentation clock, never the student's recorded experiment.
  function replayState(state, delta) {
    var replay=state.explanationReview;
    if (!replay) return state;
    replay.elapsed=clamp((replay.elapsed||0)+Math.max(0,Number(delta)||0),0,9);
    var time=replay.elapsed,path=clamp(time/5,0,1),solid=!!window.MebiData.getReagent(state.selectedSlot2).solid;
    var pose=sample(path,solid),contact=(solid?SOLID_FLOW_START:.22)*5,progress=clamp((time-contact)/(9-contact),0,1);
    var initial=Number(state.activeReaction.tempInit),final=Number(state.observation.record.temperature.final);
    return Object.assign({},state,{labStep:time<=contact?'predict':time<9?'reacting':'observed',
      currentTemp:initial+(final-initial)*ease(progress),explanationReplayProgress:progress,
      experiment:Object.assign({},get(state),{mode:time>0&&time<5?'explanation-replay':'idle',path:time<5?path:0,
        transfer:pose.fraction,flow:time>0&&time<4&&pose.fraction>0?1:0,completionNotified:true})});
  }
  function esc(value) { return String(value == null ? '' : value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  function number(value, digits) { return Number(value).toLocaleString('tr-TR', { minimumFractionDigits:digits || 0, maximumFractionDigits:digits == null ? 1 : digits }); }
  function concentration(value) { return value == null ? '—' : number(value, 3) + ' mol/L'; }
  function temperature(state) {
    var reaction = state.activeReaction;
    var initial = reaction ? Number(reaction.tempInit) : 22;
    var current = Number(state.currentTemp);
    if (!isFinite(initial)) initial = 22;
    if (!isFinite(current)) current = initial;
    var delta = Math.round((current - initial) * 10) / 10;
    var change = (delta > 0 ? '+' : delta < 0 ? '−' : '') + number(Math.abs(delta),1) + ' °C';
    var estimated = state.explanationReview ? state.observation.record.temperature.estimated : reaction && reaction.temperatureEstimated;
    var modelNote = reaction && estimated && state.labStep === 'observed' ? reaction.temperatureModelNote : '';
    var minimum = 0, maximum = 100;
    var noticeable = window.MebiData.isNoticeableTemperatureChange ? window.MebiData.isNoticeableTemperatureChange(delta) : delta !== 0;
    return { initial:initial, current:current, delta:delta, minimum:minimum, maximum:maximum,
      estimated:estimated, modelNote:modelNote, change:change,
      changeLabel:modelNote ? 'ΔT ≈ ' + change + ' (model)' : 'ΔT: ' + change,
      zeroPercent:(0 - minimum) / (maximum - minimum) * 100,
      startPercent:clamp(initial,minimum,maximum), currentPercent:clamp(current,minimum,maximum),
      trend:!noticeable ? (delta === 0 ? 'Sabit' : 'Belirgin değişim yok') : delta > 0 ? '↑ Artış' : '↓ Düşüş' };
  }
  /* Row layout: every row reads "substance · where → amount" over one bar, so beaker
   * contents, transfer and temperature share a single visual grammar. The temperature bar
   * is centred on the start value (±TEMP_SPAN °C) and outlines the "no noticeable change" band. */
  var TEMP_SPAN = 4;
  function temperatureScale(t) {
    var noticeable = (window.MebiData.temperature && window.MebiData.temperature.noticeable) || 1;
    var pos = function(v) { return clamp(50 + (v - t.initial) / TEMP_SPAN * 50, 0, 100); };
    var current = pos(t.current), threshold = noticeable / TEMP_SPAN * 50;
    var state = Math.abs(t.delta) < noticeable - 1e-9 ? 'flat' : t.delta > 0 ? 'rise' : 'fall';
    return { left:Math.min(50, current), width:Math.abs(current - 50), current:current, bandLeft:50 - threshold, bandWidth:threshold * 2, state:state };
  }
  function statusText(state) {
    var e = get(state);
    if (state.labStep === 'observed') return needsFinalReading(state) && reading(state).initial ? 'Son okuma bekleniyor' : 'Tamamlandı';
    if (state.labStep === 'reacting') return 'Tepkime sürüyor';
    if (e.transfer >= 1) return 'Aktarıldı';
    return e.transfer > 0 || e.mode !== 'idle' ? 'Aktarılıyor' : 'Hazır';
  }
  /* Virtual reaction condition (only ratio-dependent pairs). It is chosen in the Seç step and
   * saved with the prediction; before pouring it may only be changed by going back to Seç
   * (a new prediction is asked for). Locked from the first drop. */
  function conditionEditable(state) {
    var e = get(state);
    return state.screen === 'lab' && state.labStep === 'ready' && !(e.transfer > 0) && (e.mode === 'idle' || !e.mode);
  }
  function conditionHTML(state) {
    var D = window.MebiData, list = D.reactionConditions && D.reactionConditions(state.selectedSlot1, state.selectedSlot2);
    if (!list) return '';
    var current = D.reactionCondition(state.selectedSlot1, state.selectedSlot2), editable = conditionEditable(state);
    // Teacher review: the condition is fixed in the Seç step; here it is shown, not chosen.
    var chosen = list.filter(function(c) { return c.id === current; })[0] || list[0];
    return '<div class="experiment-condition is-fixed" role="group" aria-label="Tepkime koşulu (sanal)"><span class="experiment-condition-label">Koşul</span><b class="experiment-condition-value" title="' + esc(chosen.label) + '">' + esc(chosen.short) + '</b>' +
      (editable ? '<button type="button" data-action="changeCondition" data-experiment-condition>Koşulu değiştir</button>' : '') +
      '<small class="experiment-condition-note" data-experiment-condition-note>' + (editable ? 'Seçimde belirlendi' : 'Kilitli') + '</small></div>';
  }
  function rowHTML(cls, name, where, valueHTML, meter) {
    return '<div class="experiment-row ' + cls + '"><div class="experiment-row-head"><span class="experiment-row-name">' + name + (where ? '<small>' + where + '</small>' : '') + '</span><span class="experiment-row-value">' + valueHTML + '</span></div>' + meter + '</div>';
  }
  function barHTML(key, label, value, maximum, unit, cls) {
    var percent = clamp(value / maximum, 0, 1) * 100;
    return '<div class="experiment-amount-meter experiment-row-bar' + (cls ? ' ' + cls : '') + '" role="meter" aria-label="' + esc(label) + '" aria-valuemin="0" aria-valuemax="' + maximum + '" aria-valuenow="' + value + '" aria-valuetext="' + number(value,unit === 'g' ? 3 : 1) + ' ' + unit + '" data-experiment-meter="' + key + '" data-meter-unit="' + unit + '"><span class="experiment-amount-fill" style="width:' + percent + '%"></span></div>';
  }
  function cardHTML(state) {
    var a = window.MebiData.getReagent(state.selectedSlot1), b = window.MebiData.getReagent(state.selectedSlot2), q = quantities(state), t = temperature(state);
    var m1 = initialAmount(a).solidGrams, m2 = initialAmount(b).solidGrams, massScale = m1 + m2;
    var initialKey = a.solid ? 'initialGrams' : 'initialMl', sourceKey = b.solid ? 'remainingGrams' : 'remainingMl', movedKey = b.solid ? 'transferredGrams' : 'transferredMl';
    var initialUnit = a.solid ? 'g' : 'mL', sourceUnit = b.solid ? 'g' : 'mL', digits = function(solid) { return solid ? 3 : 1; }; // fixed decimals: live values keep a constant width
    var finished = state.labStep === 'observed', ts = temperatureScale(t);
    var mixtureValue = !a.solid || !b.solid ? 'volume' : 'inputGrams', mixtureUnit = mixtureValue === 'volume' ? 'mL' : 'g';
    // Teacher review: derived values are named, matched with their substance and marked as "no reaction assumed".
    var concItem = function(r, n) { var v = q['concentration' + n]; return r.solid ? '' : '<span class="olcum-derisim-deger"><b>' + esc(r.f) + '</b> <span data-experiment-value="concentration' + n + '">' + (v == null ? '—' : number(v,3)) + '</span> M</span>'; };
    var conc = (!a.solid || !b.solid) ? '<div class="experiment-concentrations olcum-derisim"><small>Başlangıç miktarlarına göre hesaplanan derişim (tepkime yok varsayımı)</small>' + concItem(a,1) + concItem(b,2) + '</div>' : '';
    // The solid in the mixture is already shown by its own row (initial or transferred grams).
    var mixtureWhere = mixtureValue === 'volume' ? '' : 'kuru katılar';
    var finalLabel = t.estimated ? 'Son (tahmini)' : 'Son';
    // Yeni düzen: the left 'Ölçüm alanı' panel. Temperature (the student's own readings and the open reading form) first, then the beakers.
    return '<section class="experiment-live-data experiment-rows" data-layout="vertical" aria-labelledby="experimentLiveTitle"><header class="experiment-card-heading"><strong id="experimentLiveTitle">Ölçüm alanı</strong><span class="experiment-status" data-experiment-status>' + statusText(state) + '</span>' +
      '<button type="button" class="olcum-ac" data-action="toggleOlcumAlani" aria-expanded="' + !!state.olcumAcik + '" aria-label="' + (state.olcumAcik ? 'Ölçüm alanını daralt' : 'Ölçüm alanını genişlet') + '">' + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4.5" width="18" height="15" rx="3"/><path d="M9 4.5v15"/><path class="olcum-ok" d="m13.5 9.5 2.5 2.5-2.5 2.5"/></svg></button></header>' +
      readingRowHTML(state) + '<h4 class="olcum-baslik">Beherler</h4>' + conditionHTML(state) +
      rowHTML('is-first', '<strong class="experiment-formula">' + esc(a.f) + '</strong>', '1. beher' + (a.solid ? '' : ' · ' + number(q.molarity1,2) + ' M'),'<span data-experiment-value="' + initialKey + '">' + number(q[initialKey],digits(a.solid)) + ' ' + initialUnit + '</span>',
        barHTML(initialKey,'Birinci Beherdeki Başlangıç Miktarı',q[initialKey],a.solid ? m1 : 100,initialUnit,a.solid ? 'is-solid' : 'is-liquid')) +
      rowHTML('is-source', '<strong class="experiment-formula">' + esc(b.f) + '</strong>', 'aktarılan / kalan' + (b.solid ? '' : ' · ' + number(q.molarity2,2) + ' M'),'<span data-experiment-value="' + movedKey + '">' + number(q[movedKey],digits(b.solid)) + '</span> / <span data-experiment-value="' + sourceKey + '">' + number(q[sourceKey],digits(b.solid)) + ' ' + sourceUnit + '</span>',
        barHTML(sourceKey,'İkinci Beherde Kalan Miktar',q[sourceKey],b.solid ? m2 : 50,sourceUnit,'is-split ' + (b.solid ? 'is-solid' : 'is-liquid'))) +
      rowHTML('experiment-card-mixture', '<strong>Karışım</strong>', mixtureWhere, '<span data-experiment-value="' + mixtureValue + '">' + number(q[mixtureValue],digits(mixtureValue === 'inputGrams')) + ' ' + mixtureUnit + '</span>',
        barHTML(mixtureValue,'Karışım Miktarı',q[mixtureValue],mixtureValue === 'volume' ? 100 : massScale,mixtureUnit,'is-mixture') + conc) +
      '<p class="olcum-not">Yaklaşık model verisi · termometre ±0,5 °C</p></section>';
  }
  // Job 4: the bench panel no longer prints the thermometer's value; the student reads it on the
  // thermometer and the panel shows the student's own readings (and ΔT once both are in).
  function readingRowHTML(state) {
    var r = state.explanationReview && state.observation && state.observation.record && state.observation.record.temperature.read ? state.observation.record.temperature.read : null;
    var ini = r ? { value:r.initial } : reading(state).initial, fin = r ? { value:r.final } : reading(state).final;
    var delta = ini && fin ? Math.round((fin.value - ini.value) * 10) / 10 : null;
    var openWhich = r ? [] : ['initial','final'].filter(function(w) { return readingOpen(state, w) && !reading(state)[w]; });
    var open = openWhich.map(function(w) { return readingHTML(state, w); }).join('');
    // tuy: saved readings become chips under the one-line entry; the reading not due yet is a grey chip.
    var chip = function(name, v, which) {
      if (v) return '<span class="nt-chip ok">' + name + ' <b>' + number(v.value,1) + ' °C</b></span>';
      if (openWhich.indexOf(which) >= 0) return '';
      return which === 'final' ? '<span class="nt-chip">Son · tepkimeden sonra</span>' : '';
    };
    var chips = chip('İlk', ini, 'initial') + chip('Son', fin, 'final') +
      (delta == null ? '' : '<span class="nt-chip is-delta">ΔT <b>' + (delta > 0 ? '+' : delta < 0 ? '−' : '') + number(Math.abs(delta),1) + ' °C</b></span>');
    return '<section class="experiment-row experiment-temperature is-read' + (open ? ' has-open-reading' : '') + '" aria-label="Sıcaklık: senin okumaların"><div class="experiment-row-head"><span class="experiment-row-name"><strong>Sıcaklık</strong><small>termometreden oku</small></span></div>' +
      open + (chips ? '<div class="experiment-read-cells nt-chips" role="group" aria-label="Sıcaklık kaydı">' + chips + '</div>' : '') + '</section>';
  }
  function actionsHTML() {
    return '<div class="experiment-live-actions"><button type="button" class="mebi-btn mebi-btn-secondary mebi-btn-sm" data-action="restartExperiment">' + window.MebiSVG.icon('reset') + '<span>Deneyi Yeniden Başlat</span></button><button type="button" class="mebi-btn mebi-btn-secondary mebi-btn-sm" data-action="changeReactants">' + window.MebiSVG.icon('undo') + '<span>Tepkenleri Değiştir</span></button></div>';
  }
  /* Ready-to-pour card: the mixture line (reactants with state symbols and amounts, products
   * unknown), the student's own locked prediction as four "watch while pouring" signs, one
   * primary action and small secondary actions. It never reveals the expected result. */
  var POUR_SIGNS = [['gas','Kabarcık','gas'],['precipitate','Yeni katı','precipitate'],['color','Renk','color'],['temp','Sıcaklık','temp']];
  function amountText(reagent, partner) {
    var amount = initialAmount(reagent, partner);
    return reagent.solid ? number(amount.solidGrams,1) + ' g' : number(amount.solutionMl,0) + ' mL · ' + number(amount.molarity,2) + ' M';
  }
  function signValue(key, choice) {
    if (key === 'temp') return { up:['artar',true], down:['düşer',true], flat:['belirgin değişmez',false], unsure:['kararsız',false] }[choice] || ['—',false];
    return { yes:['evet',true], no:['hayır',false], unsure:['kararsız',false] }[choice] || ['—',false];
  }
  function signsHTML(state, title, label) {
    var record = state.predictionRecord, answers = (record && record.answers) || state.predictionAnswers || {};
    var signs = POUR_SIGNS.map(function(s) {
      var v = signValue(s[0], answers[s[0]] && answers[s[0]].choice);
      return '<li class="pour-sign' + (v[1] ? ' is-predicted' : '') + '"><span class="pour-sign-icon" aria-hidden="true">' + window.MebiSVG.icon(s[2]) + '</span><strong>' + s[1] + '</strong><small>' + v[0] + '</small></li>';
    }).join('');
    return '<div class="pour-watch"><div class="pour-watch-head"><span>' + title + '</span><span class="pour-watch-key"><i aria-hidden="true"></i>senin tahminin</span></div>' +
      '<ul class="pour-signs" aria-label="' + label + '">' + signs + '</ul></div>';
  }
  function linksHTML() {
    return '<div class="pour-card-links"><button type="button" data-action="restartExperiment" data-short="Baştan" aria-label="Deneyi Yeniden Başlat">' + window.MebiSVG.icon('reset') + '<span>Yeniden başlat</span></button><span class="pour-card-sep" aria-hidden="true"></span><button type="button" data-action="changeReactants" data-short="Değiştir" aria-label="Tepkenleri Değiştir"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 7h11l-3-3M17 17H6l3 3"/></svg><span>Tepkenleri değiştir</span></button></div>';
  }
  /* While the mixture is poured and reacts: live status, elapsed time, the same four signs
   * (the student's own prediction, never the result) and a progress bar. The bar follows the
   * transfer while pouring, then fills over the watch period before the observation card. */
  var WATCH_MS = 4200;
  function elapsedText(ms) { var s = Math.max(0, Math.floor(ms / 1000)); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }
  function liveProgress(state) {
    var e = get(state);
    if (state.labStep === 'pouring') return { label:'Aktarılıyor', percent:clamp(e.transfer,0,1) * 100 };
    return { label:'Değişimleri izle', percent:e.watchSince ? clamp((Date.now() - e.watchSince) / WATCH_MS,0,1) * 100 : 0 };
  }
  function liveCardHTML(state) {
    var e = get(state), now = Date.now();
    if (!e.liveSince) e.liveSince = now;
    if (state.labStep === 'reacting' && !e.watchSince) e.watchSince = now;
    var p = liveProgress(state);
    return '<div class="bench-dock pour-card live-card" id="benchDock">' +
      '<span class="live-card-badge"><span class="live-card-dot" aria-hidden="true"></span>Canlı</span>' +
      '<div class="live-card-head"><h3 class="dock-title pour-card-title">Tepkime sürüyor</h3><span class="live-card-time" data-live-elapsed aria-label="Geçen süre">' + elapsedText(now - e.liveSince) + '</span></div>' +
      signsHTML(state, 'Şimdi izle', 'Tahminin: şimdi izlenecek belirtiler') +
      '<div class="live-card-progress"><div class="live-card-bar" aria-hidden="true"><i data-live-bar style="width:' + p.percent.toFixed(1) + '%"></i></div><span class="live-card-label" data-live-label role="status">' + p.label + '</span></div>' +
      linksHTML() +
    '</div>';
  }
  var liveTimer = null;
  function tickLive(state) {
    if (liveTimer) return;
    liveTimer = window.setInterval(function() {
      var time = document.querySelector('[data-live-elapsed]'), e = state.experiment;
      if (!time || !e || !e.liveSince) { window.clearInterval(liveTimer); liveTimer = null; return; }
      var text = elapsedText(Date.now() - e.liveSince); if (time.textContent !== text) time.textContent = text;
      var p = liveProgress(state), bar = document.querySelector('[data-live-bar]'), label = document.querySelector('[data-live-label]');
      if (bar) bar.style.width = p.percent.toFixed(1) + '%';
      if (label && label.textContent !== p.label) label.textContent = p.label;
      var oran = document.querySelector('.masa[data-asama="deney"] .masa-ilerleme'); if (oran) oran.style.setProperty('--oran', (p.percent / 100).toFixed(3));
    }, 200);
  }
  function pourCardHTML(state) {
    var a = window.MebiData.getReagent(state.selectedSlot1), b = window.MebiData.getReagent(state.selectedSlot2);
    var term = function(r) { return '<span class="pour-term"><strong>' + esc(r.f) + '</strong><sub>' + (r.solid ? '(k)' : '(suda)') + '</sub></span>'; };
    var shield = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/></svg>';
    var e = get(state);
    return '<div class="bench-dock pour-card" id="benchDock">' +
      '<h3 class="dock-title pour-card-title">Karıştırmaya hazır</h3>' +
      '<div class="pour-mixture" role="group" aria-label="Karışım: ' + esc(a.f) + ' ve ' + esc(b.f) + ', ürünler gözlemle bulunacak">' +
        '<div class="pour-equation">' + term(a) + '<span class="pour-op" aria-hidden="true">+</span>' + term(b) + '<span class="pour-op" aria-hidden="true">→</span><span class="pour-unknown" aria-hidden="true">?</span></div>' +
        '<div class="pour-amounts"><span>' + amountText(a,b) + '</span><span>' + amountText(b,a) + '</span></div>' +
      '</div>' +
      signsHTML(state, 'Dökerken izle', 'Tahminin: dökerken izlenecek belirtiler') +
      '<button class="mebi-btn mebi-btn-primary dock-btn-full pour-card-action" data-action="triggerPour"' + (needsInitialReading(state) ? ' disabled' : '') + '>' + window.MebiSVG.icon('flaskIc') + '<span>Beheri Dök</span></button>' +
      '<p class="experiment-transfer-status pour-card-status" id="experimentTransferStatus" role="status" aria-live="polite">' + (needsInitialReading(state) ? 'Önce soldaki Ölçüm alanında ilk sıcaklığı kaydet' : e.safetyAccepted ? '' : shield + 'Önce kısa bir güvenlik kontrolü açılır') + '</p>' +
      linksHTML() +
    '</div>';
  }
  /* "Deneyi Tekrar Gözle" (from the explanation card): the live card's skin while the recorded
   * experiment replays — badge and elapsed time, the mixture, a progress bar, the student's own
   * OBSERVATION record as four signs, one "what to look for" line and the way back. lab-scene.js
   * updates time, bar, badge and status in place (updateReviewCard). */
  var REPLAY_SECONDS = 9;
  function reviewCardHTML(state) {
    var a = window.MebiData.getReagent(state.selectedSlot1), b = window.MebiData.getReagent(state.selectedSlot2);
    var term = function(r) { return '<span class="pour-term"><strong>' + esc(r.f) + '</strong><sub>' + (r.solid ? '(k)' : '(suda)') + '</sub></span>'; };
    var O = window.MebiObservation, record = state.observation && state.observation.record;
    var rows = O && O.answerSummary ? O.answerSummary(record, state) : [];
    var replay = state.explanationReview || {}, done = replay.elapsed >= REPLAY_SECONDS;
    var signs = rows.map(function(r) {
      var seen = /^(yes|up|down)$/.test(r.value);
      return '<li class="pour-sign review-sign' + (seen ? ' is-predicted' : '') + '" title="' + esc(r.label + ': ' + r.answer) + '"><span class="review-glyph" data-v="' + r.value + '" aria-hidden="true">' + r.glyph + '</span><strong>' + esc(r.short) + '</strong><small>' + esc(r.brief) + '</small></li>';
    }).join('');
    var back = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>';
    var pause = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M9 6v12M15 6v12"/></svg>';
    return '<aside class="bench-dock pour-card live-card review-card explanation-review-dock' + (done ? ' is-done' : '') + '" id="benchDock" aria-labelledby="reviewCardTitle">' +
      '<span class="live-card-badge" data-review-badge><span class="live-card-dot" aria-hidden="true"></span><span data-review-badge-text>' + (done ? 'İzleme tamamlandı' : 'Tekrar izleniyor') + '</span></span>' +
      '<div class="live-card-head"><h3 class="dock-title pour-card-title" id="reviewCardTitle">Deneyi Tekrar Gözle</h3><span class="live-card-time" data-review-elapsed aria-label="Geçen süre">' + elapsedText((replay.elapsed || 0) * 1000) + '</span></div>' +
      '<div class="pour-mixture" role="group" aria-label="Karışım: ' + esc(a.f) + ' ve ' + esc(b.f) + '"><div class="pour-equation">' + term(a) + '<span class="pour-op" aria-hidden="true">+</span>' + term(b) + '</div></div>' +
      '<div class="live-card-progress"><div class="live-card-bar" aria-hidden="true"><i data-review-bar style="width:' + Math.min(100, (replay.elapsed || 0) / REPLAY_SECONDS * 100).toFixed(1) + '%"></i></div><span class="live-card-label" id="explanationReplayStatus" role="status">' + (done ? 'Tekrar tamamlandı' : 'Maddeler karıştırılıyor…') + '</span></div>' +
      (rows.length ? '<div class="pour-watch"><div class="pour-watch-head"><span>Gözlem kaydım</span><span class="pour-watch-key"><i aria-hidden="true"></i>senin gözlemin</span></div><ul class="pour-signs" aria-label="Kaydettiğim gözlem">' + signs + '</ul></div>' : '') +
      '<p class="review-card-look"><strong>Neye bak?</strong> Kabarcık, bulanıklık ya da renk değişimi görüyor musun? Kaydınla karşılaştır.</p>' +
      '<button type="button" class="mebi-btn mebi-btn-primary dock-btn-full pour-card-action" data-action="closeExplanationExperiment">' + back + '<span>' + (replay.from === 'observation' ? 'Karşılaştırmaya Dön' : 'Yorum Kartına Dön') + '</span></button>' +
      '<div class="pour-card-links"><button type="button" data-action="toggleExplanationReplay" data-review-pause aria-pressed="' + (replay.paused ? 'true' : 'false') + '"' + (done ? ' disabled' : '') + '>' + pause + '<span>' + (replay.paused ? 'Devam et' : 'Duraklat') + '</span></button><span class="pour-card-sep" aria-hidden="true"></span><button type="button" data-action="restartExplanationReplay">' + window.MebiSVG.icon('reset') + '<span>Baştan izle</span></button></div>' +
    '</aside>';
  }
  // Called every frame by the laboratory scene while the replay runs.
  function updateReviewCard(replay, state) {
    var card = document.querySelector('#benchDock.review-card, .deney-tekrar');
    if (!card || !replay) return;
    card.querySelectorAll('[data-kare]').forEach(function(f) {
      var src = replay.kare && replay.kare[f.dataset.kare], img = f.querySelector('img');
      if (src ? img.getAttribute('src') !== src : !img.hidden) { if (src) img.src = src; else img.removeAttribute('src'); img.hidden = !src; f.classList.toggle('is-dolu', !!src); }
    });
    var done = replay.elapsed >= REPLAY_SECONDS, set = function(el, text) { if (el && el.textContent !== text) el.textContent = text; };
    set(card.querySelector('[data-review-elapsed]'), elapsedText(replay.elapsed * 1000));
    var bar = card.querySelector('[data-review-bar]'); if (bar) bar.style.width = Math.min(100, replay.elapsed / REPLAY_SECONDS * 100).toFixed(1) + '%';
    card.classList.toggle('is-done', done); card.classList.toggle('is-paused', !!replay.paused && !done);
    set(card.querySelector('[data-review-badge-text]'), done ? 'İzleme tamamlandı' : replay.paused ? 'Duraklatıldı' : 'Tekrar izleniyor');
    var t = state && isFinite(state.currentTemp) ? number(state.currentTemp,1) + ' °C' : '';
    set(document.getElementById('explanationReplayStatus'), done ? 'Tekrar tamamlandı' + (t ? ' · Son sıcaklık ' + t : '') : replay.paused ? 'Duraklatıldı' : replay.elapsed < 5 ? 'Maddeler karıştırılıyor…' : 'Değişimleri gözle…');
    var pause = card.querySelector('[data-review-pause]') || document.querySelector('[data-review-pause]');
    if (pause) { pause.disabled = done; pause.setAttribute('aria-pressed', replay.paused && !done ? 'true' : 'false'); set(pause.querySelector('span'), replay.paused && !done ? 'Devam et' : 'Duraklat'); }
  }
  function safetyIconSVG(kind) {
    if (kind === 'headerWarn') {
      return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13.2"/><circle cx="12" cy="16.8" r="0.6" fill="currentColor"/></svg>';
    }
    if (kind === 'ppeWarn') {
      return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M7.5 11h2.2a1.6 1.6 0 0 1 4.6 0h2.2"/><circle cx="9.3" cy="11.5" r="1.7"/><circle cx="14.7" cy="11.5" r="1.7"/></svg>';
    }
    if (kind === 'chemicalWarn') {
      return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><path d="M10.4 9.5h3.2"/><path d="M11.1 9.5v2.2l-2 3.3a.75.75 0 0 0 .64 1.15h4.52a.75.75 0 0 0 .64-1.15l-2-3.3V9.5"/></svg>';
    }
    if (kind === 'envWarn') {
      return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><path d="M12 9c-1.35 1.75-2.1 2.8-2.1 3.85a2.1 2.1 0 0 0 4.2 0c0-1.05-.75-2.1-2.1-3.85z"/><line x1="8.6" y1="17.2" x2="15.4" y2="17.2"/></svg>';
    }
    if (kind === 'emergencyWarn') {
      return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="7.86 2 16.14 2 22 7.86 22 16.14 16.14 22 7.86 22 2 16.14 2 7.86 7.86 2"/><line x1="12" y1="7.8" x2="12" y2="12.6"/><circle cx="12" cy="16.2" r="0.7" fill="currentColor"/></svg>';
    }
    if (kind === 'miniWarn') {
      return '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M7.13 2.3a1 1 0 0 1 1.74 0l5.4 9.5A1 1 0 0 1 13.4 13.3H2.6a1 1 0 0 1-.87-1.5l5.4-9.5zM8 5.5a.65.65 0 0 0-.65.65v2.7a.65.65 0 0 0 1.3 0v-2.7A.65.65 0 0 0 8 5.5zm0 5.6a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5z"/></svg>';
    }
    return '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3.2 8.4 6.5 11.7 12.8 4.6"/></svg>';
  }
  // Same short rules and icons as the selection card (data.js SAFETY_NOTICES).
  var SPECIFIC_RULE_ICONS = {
    teacher: '<circle cx="12" cy="7" r="3.2"/><path d="M5 20c.8-3.6 3.6-5.6 7-5.6s6.2 2 7 5.6"/>',
    glove: '<path d="M8 13V6a1.5 1.5 0 0 1 3 0v5M11 11V4.5a1.5 1.5 0 0 1 3 0V11M14 11V5.5a1.5 1.5 0 0 1 3 0V13M8 13l-1.6-2.1a1.6 1.6 0 0 0-2.6 1.9L7 18a5 5 0 0 0 4.2 2.4H13a4 4 0 0 0 4-4V13"/>',
    bin: '<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13"/><path d="M10 11v5M14 11v5"/>',
    home: '<path d="M4 11 12 4l8 7v9H4z"/><path d="M4 4l16 16"/>',
    gas: '<path d="M4 9c2-2 4 2 6 0s4 2 6 0 3 1 4 0M4 14c2-2 4 2 6 0s4 2 6 0 3 1 4 0"/>',
    screen: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>'
  };
  var SPECIFIC_ICONS = {
    chlorine: '<path d="M9 3h6M10 3v6.2L4.7 18.4A1.7 1.7 0 0 0 6.2 21h11.6a1.7 1.7 0 0 0 1.5-2.6L14 9.2V3"/><path d="M7.5 15h9"/>',
    lead: '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><path d="M12 9v4.2"/><circle cx="12" cy="16.8" r=".6" fill="currentColor"/>'
  };
  function lineIcon(paths, size) {
    return '<svg viewBox="0 0 24 24" width="' + size + '" height="' + size + '" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + paths + '</svg>';
  }
  function specificRowHTML(notice, idx, isChecked) {
    var rules = (notice.rules || []).map(function(r) {
      return '<li>' + lineIcon(SPECIFIC_RULE_ICONS[r[0]] || '', 15) + '<span>' + esc(r[1]) + '</span></li>';
    }).join('');
    return '<div class="experiment-safety-row is-specific is-' + notice.kind + (isChecked ? ' is-checked' : '') + '" role="checkbox" aria-checked="' + (isChecked ? 'true' : 'false') + '" tabindex="0" data-action="toggleSafetyCheck" data-arg="' + idx + '" data-safety-control="item-' + idx + '" aria-label="Bu deneye özel: ' + esc(notice.title) + '">' +
      '<div class="experiment-safety-specific-icon" aria-hidden="true">' + lineIcon(SPECIFIC_ICONS[notice.kind] || SPECIFIC_ICONS.lead, 28) + '</div>' +
      '<div class="experiment-safety-row-body">' +
        '<p class="experiment-safety-specific-eyebrow">' + safetyIconSVG('miniWarn') + '<span>Bu deneye özel · önce bunu oku</span></p>' +
        '<strong class="experiment-safety-specific-title">' + esc(notice.heading || notice.title) + '</strong>' +
        '<p class="experiment-safety-specific-lead">' + esc(notice.text) + '</p>' +
        (rules ? '<ul class="experiment-safety-specific-rules">' + rules + '</ul>' : '') +
      '</div>' +
      '<div class="experiment-safety-specific-side">' +
        '<span class="experiment-safety-status-tag">' + (isChecked ? '✓ Okundu' : 'Okunacak') + '</span>' +
        '<div class="experiment-safety-check-box" aria-hidden="true">' + safetyIconSVG('tick') + '</div>' +
      '</div>' +
    '</div>';
  }
  function safetyHTML(state) {
    var e = get(state);
    if (!e.safetyOpen) return '';
    var checks = safetyChecks(state), total = checks.length, notice = safetyNotice(state);
    var checkedCount = checks.filter(Boolean).length;
    var allDone = checkedCount === total;
    var rows = [
      ['chemicalWarn', 'Tehlikeyi tanı', 'Gerçek laboratuvarda kimyasal etiketlerini ve tehlike işaretlerini öğretmeninle incele. Maddelere doğrudan dokunma; onları tatma veya koklama.'],
      ['envWarn', 'Riski ve atığı değerlendir', 'Yalnızca öğretmenin onayladığı madde ve miktarlarla çalış. Atıkları lavaboya dökme; kurumunun laboratuvar güvenliği ve atık kurallarına uy.'],
      ['ppeWarn', 'Önlemini al', 'Gerçek deneyde uygun gözlük, önlük ve gereken eldiveni öğretmeninin yönlendirmesiyle kullan. Çalışma alanını düzenli tut.'],
      ['emergencyWarn', 'Beklenmedik duruma hazırlan', 'Dökülme veya beklenmedik bir durumda işlemi durdur, öğretmenine haber ver. Kendi başına müdahale etme.']
    ];
    // The pair's own warning (teacher review) is read first: full width, its own tone, short rules.
    // It keeps the last checkbox index so the stored checks stay in step.
    var specificIndex = rows.length;
    var acceptTitle = allDone
      ? 'Tüm güvenlik kuralları onaylandı, deneye başlayabilirsiniz.'
      : 'Devam etmek için lütfen ' + total + ' güvenlik uyarısının tamamını işaretleyerek onaylayın (' + checkedCount + '/' + total + ').';
    return '<div class="experiment-safety-backdrop">' +
      '<section class="experiment-safety-card' + (allDone ? ' is-all-approved' : '') + '" role="dialog" aria-modal="true" aria-labelledby="experimentSafetyTitle" aria-describedby="experimentSafetyNote">' +
        '<header class="experiment-safety-header">' +
          '<div class="experiment-safety-header-main">' +
            '<div class="experiment-safety-header-icon" aria-hidden="true">' + safetyIconSVG('headerWarn') + '</div>' +
            '<div class="experiment-safety-title-wrap">' +
              '<div class="experiment-safety-badges">' +
                '<span class="mebi-badge-sunken mebi-badge-warning">' + safetyIconSVG('miniWarn') + '<span>LABORATUVAR GÜVENLİK PROTOKOLÜ</span></span>' +
                '<span id="experimentSafetyProgress" role="status" class="experiment-safety-progress-pill' + (allDone ? ' is-complete' : '') + '">' + checkedCount + ' / ' + total + ' Okundu</span>' +
              '</div>' +
              '<h2 id="experimentSafetyTitle">Deneyden Önce Güvenlik</h2>' +
              // Teacher review: this sentence stays visible on the safety card, word for word.
              '<p class="experiment-safety-virtual">' + safetyIconSVG('miniWarn') + '<span>Sanal gösterim; gerçek deney yönergesi değildir.</span></p>' +
              '<p class="experiment-safety-intro" id="experimentSafetyNote">' + (total === 5 ? 'Beş' : 'Dört') + ' hatırlatmayı oku ve işaretle. Maddeler evde karıştırılmamalıdır. Tehlikeli maddeler ve atıklar kurumun laboratuvar güvenliği kurallarına göre yönetilir.</p>' +
            '</div>' +
          '</div>' +
          '<button type="button" class="experiment-safety-check-all' + (allDone ? ' is-all-checked' : '') + '" data-action="toggleAllSafetyChecks" data-safety-control="check-all">' +
            safetyIconSVG('tick') +
            '<span>' + (allDone ? 'İşaretleri Kaldır' : 'Hepsini Okudum') + '</span>' +
          '</button>' +
        '</header>' +
        '<div class="experiment-safety-content" role="group" aria-label="Güvenlik uyarıları onay listesi">' +
          (notice ? specificRowHTML(notice, specificIndex, !!checks[specificIndex]) : '') +
          rows.map(function(row, idx) {
            var isChecked = !!checks[idx];
            return '<div class="experiment-safety-row' + (row[3] ? ' ' + row[3] : '') + (isChecked ? ' is-checked' : '') + '" role="checkbox" aria-checked="' + (isChecked ? 'true' : 'false') + '" tabindex="0" data-action="toggleSafetyCheck" data-arg="' + idx + '" data-safety-control="item-' + idx + '">' +
              '<div class="experiment-safety-icon-badge" aria-hidden="true">' +
                safetyIconSVG(row[0]) +
                '<span class="experiment-safety-warn-corner">' + safetyIconSVG('miniWarn') + '</span>' +
              '</div>' +
              '<div class="experiment-safety-row-body">' +
                '<div class="experiment-safety-row-title">' +
                  '<strong>' + row[1] + '</strong>' +
                  '<span class="experiment-safety-status-tag">' + (isChecked ? '✓ Okundu' : 'Okunacak') + '</span>' +
                '</div>' +
                '<p>' + row[2] + '</p>' +
              '</div>' +
              '<div class="experiment-safety-check-box" aria-hidden="true">' +
                safetyIconSVG('tick') +
              '</div>' +
            '</div>';
          }).join('') +
        '</div>' +
        '<footer class="experiment-safety-footer">' +
          '<button type="button" class="mebi-btn mebi-btn-secondary mebi-btn-sm" data-action="cancelExperimentSafety">Şimdilik Geri Dön</button>' +
          '<button type="button" class="experiment-safety-accept' + (allDone ? ' is-ready' : ' is-disabled') + '" id="experimentSafetyAccept" data-action="acceptExperimentSafety" data-safety-control="accept" aria-describedby="experimentSafetyProgress"' + (allDone ? '' : ' disabled') + ' title="' + esc(acceptTitle) + '">' +
            '<span>Okudum · Sanal Deneye Geç</span>' +
            window.MebiSVG.icon('check') +
          '</button>' +
        '</footer>' +
      '</section>' +
    '</div>';
  }
  // The card sits in the content column (the same edges as the other cards), a gap below the
  // full-width header bar (or the phone's step strip).
  function dockSafety() {
    var backdrop = document.querySelector('#app .experiment-safety-backdrop:not(.is-leaving)');
    document.body.classList.toggle('has-safety-dock', !!backdrop);
    if (!backdrop) return;
    var stepper = document.querySelector('#mebiStageHeader .mebi-stepper'), strip = document.querySelector('#mebiHeaderRecall:not([hidden])');
    var bar = stepper && stepper.getBoundingClientRect().width ? stepper : strip;
    var r = bar && bar.getBoundingClientRect(), root = window.getComputedStyle(document.documentElement);
    var x = parseFloat(root.getPropertyValue('--lab-band-left')), w = parseFloat(root.getPropertyValue('--lab-band-width'));
    backdrop.classList.toggle('is-docked', !!(r && r.width && w));
    if (!r || !r.width || !w) return;
    backdrop.style.setProperty('--safety-x', x + 'px');
    backdrop.style.setProperty('--safety-w', w + 'px');
    // Kart sabit başlık barının alt kenarına yapışık asılır ve onun altından aşağı kayarak açılır.
    var head = document.getElementById('mebiStageHeader'), hb = head && head.getBoundingClientRect();
    backdrop.style.setProperty('--safety-y', (hb && hb.height ? hb.bottom : r.bottom) + 'px');
  }
  if (window.addEventListener) window.addEventListener('resize', dockSafety);
  function syncSafetyDOM(state) {
    if (window.LabScene && window.LabScene.refreshLayout) window.LabScene.refreshLayout();
    var app = document.getElementById('app');
    if (!app) return false;
    var e = get(state);
    var open = !!(state.screen === 'lab' && e.safetyOpen);
    var existing = app.querySelector('.experiment-safety-backdrop:not(.is-leaving)');
    var motion = window.MebiCardMotion;
    if (!open) {
      if (existing) {
        var leaving = function() {
          if (existing.parentNode) existing.parentNode.removeChild(existing);
          dockSafety();
          if (motion) motion.enter('.experiment-safety-card');
        };
        existing.classList.add('is-leaving');
        if (motion) motion.slideOut(existing.querySelector('.experiment-safety-card'), leaving, existing); else leaving();
      }
      wire(state);
      return true;
    }
    if (!existing) {
      app.insertAdjacentHTML('beforeend', safetyHTML(state));
      dockSafety();
      if (motion) motion.enter('.experiment-safety-card', '.experiment-safety-backdrop');
      wire(state);
      return true;
    }
    var checks = safetyChecks(state), total = checks.length;
    var checkedCount = checks.filter(Boolean).length;
    var allDone = checkedCount === total;
    dockSafety();
    var safetyCard = existing.querySelector('.experiment-safety-card');
    if (safetyCard) {
      safetyCard.classList.toggle('is-all-approved', allDone);
    }
    var acceptTitle = allDone
      ? 'Tüm güvenlik kuralları onaylandı, deneye başlayabilirsiniz.'
      : 'Devam etmek için lütfen ' + total + ' güvenlik uyarısının tamamını işaretleyerek onaylayın (' + checkedCount + '/' + total + ').';

    var pill = existing.querySelector('.experiment-safety-progress-pill');
    if (pill) {
      pill.classList.toggle('is-complete', allDone);
      pill.textContent = checkedCount + ' / ' + total + ' Okundu';
    }
    var checkAllBtn = existing.querySelector('.experiment-safety-check-all');
    if (checkAllBtn) {
      checkAllBtn.classList.toggle('is-all-checked', allDone);
      var checkAllSpan = checkAllBtn.querySelector('span');
      if (checkAllSpan) checkAllSpan.textContent = allDone ? 'İşaretleri Kaldır' : 'Hepsini Okudum';
    }
    existing.querySelectorAll('.experiment-safety-row').forEach(function(rowEl) {
      var idx = Number(rowEl.getAttribute('data-arg'));
      var isChecked = !!checks[idx];
      rowEl.classList.toggle('is-checked', isChecked);
      rowEl.setAttribute('aria-checked', isChecked ? 'true' : 'false');
      var tag = rowEl.querySelector('.experiment-safety-status-tag');
      if (tag) tag.textContent = isChecked ? '✓ Okundu' : 'Okunacak';
    });
    var acceptBtn = existing.querySelector('#experimentSafetyAccept');
    if (acceptBtn) {
      acceptBtn.disabled = !allDone;
      acceptBtn.classList.toggle('is-disabled', !allDone);
      acceptBtn.classList.toggle('is-ready', allDone);
      acceptBtn.setAttribute('title', acceptTitle);
    }
    return true;
  }
  function paint(state) {
    var e = get(state), q = quantities(state), t = temperature(state);
    ['initialMl','initialGrams','volume','remainingMl','remainingGrams','inputGrams','transferredMl','transferredGrams','concentration1','concentration2','sourceConcentration'].forEach(function(key) {
      var el = document.querySelector('[data-experiment-value="' + key + '"]');
      if (!el) return;
      // Transferred amounts share the unit printed after the remaining amount ("0,600 / 0,400 g").
      var text = /[Cc]oncentration/.test(key) ? (q[key] == null ? '—' : number(q[key],3)) : /^transferred/.test(key) ? number(q[key],/Grams/.test(key) ? 3 : 1) : /Grams/.test(key) ? number(q[key],3) + ' g' : number(q[key],1) + ' mL';
      if (el.textContent !== text) el.textContent = text;
    });
    var statusEl = document.querySelector('[data-experiment-status]'), statusLabel = statusText(state);
    if (statusEl && statusEl.textContent !== statusLabel) statusEl.textContent = statusLabel;
    var editable = conditionEditable(state);
    document.querySelectorAll('[data-experiment-condition]').forEach(function(btn) { if (btn.disabled === editable) btn.disabled = !editable; });
    var condNote = document.querySelector('[data-experiment-condition-note]'), condText = editable ? 'Seçimde belirlendi' : 'Kilitli';
    if (condNote && condNote.textContent !== condText) condNote.textContent = condText;
    document.querySelectorAll('[data-experiment-meter]').forEach(function(meter) {
      var value = meter.dataset.experimentMeter === 'temperature' ? t.current : q[meter.dataset.experimentMeter], max = Number(meter.getAttribute('aria-valuemax'));
      var isTemperature = meter.dataset.experimentMeter === 'temperature';
      var ts = isTemperature ? temperatureScale(t) : null;
      var width = (isTemperature ? ts.width : clamp(value / max, 0, 1) * 100) + '%';
      var fill = meter.querySelector('.experiment-amount-fill');
      if (fill && fill.style.width !== width) fill.style.width = width;
      if (isTemperature) {
        if (fill) fill.style.left = ts.left + '%';
        var dot = meter.querySelector('.experiment-temp-dot'); if (dot) dot.style.left = ts.current + '%';
        ['flat','rise','fall'].forEach(function(name) { meter.classList.toggle('is-' + name, ts.state === name); });
        meter.setAttribute('aria-valuemin',String(t.minimum)); meter.setAttribute('aria-valuemax',String(t.maximum));
      }
      meter.setAttribute('aria-valuenow',String(value));
      meter.setAttribute('aria-valuetext',(isTemperature ? 'Başlangıç ' + number(t.initial,1) + ' °C; anlık ' : '') + number(value,meter.dataset.meterUnit === 'g' ? 3 : 1) + ' ' + meter.dataset.meterUnit);
    });
    [['[data-experiment-value="temperature"]',number(t.current,1) + ' °C'],['[data-experiment-temperature-trend]',t.trend],['[data-experiment-temperature-delta]',t.changeLabel],['[data-experiment-temperature-end]',(state.labStep === 'observed' ? number(t.current,1) + ' °C' : '—')]].forEach(function(row) {
      var el = document.querySelector(row[0]); if (el && el.textContent !== row[1]) el.textContent = row[1];
    });
    var button = document.querySelector('[data-action="triggerPour"]');
    if (button) button.disabled = e.mode !== 'idle' || e.transfer >= 1 || e.safetyOpen || needsInitialReading(state);
    var label = document.getElementById('experimentTransferStatus');
    if (label) {
      var status = e.mode === 'returning' ? 'Beher masadaki yerine dönüyor.' : e.mode === 'manual' ? (e.transfer >= 1 ? 'Tamamı aktarıldı. Sağa sürükleyerek yerine getir veya bırak.' : 'Sola sürükle: dök · Sağa sürükle: akışı azalt ve geri al.') : e.transfer > 0 ? 'Kısmi aktarım korundu. Yeniden tutarak devam edebilirsin.' : null;
      // Before the first drop the line keeps the safety reminder (or stays empty once accepted).
      if (status === null) { if (needsInitialReading(state)) { var first = 'Önce soldaki Ölçüm alanında ilk sıcaklığı kaydet'; if (label.textContent !== first) label.textContent = first; } else if (e.safetyAccepted && label.querySelector('svg')) label.textContent = ''; }
      else if (label.textContent !== status) label.textContent = status;
    }
  }
  function wire(state) {
    if (state.screen === 'lab') wireReadings(state);
    var open = !!(state.screen === 'lab' && get(state).safetyOpen);
    document.querySelectorAll('#app > :not(.experiment-safety-backdrop)').forEach(function(node) { node.inert = open; });
    var world = document.getElementById('labWorld'); if (world) world.inert = open;
    if (open) {
      var card = document.querySelector('.experiment-safety-card');
      var active = document.activeElement;
      if (card && (!active || !card.contains(active))) {
        var acceptButton = document.getElementById('experimentSafetyAccept');
        var firstItem = card.querySelector('[data-safety-control="item-0"]');
        if (acceptButton && !acceptButton.disabled) acceptButton.focus({ preventScroll:true });
        else if (firstItem) firstItem.focus({ preventScroll:true });
      }
    }
    if (state.screen === 'lab' && state.selectedSlot1 && state.selectedSlot2) paint(state.explanationReview ? replayState(state,0) : state);
  }
  if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('keydown',function(event) {
    var dialog = document.querySelector('.experiment-safety-card');
    if (!dialog) return;
    if (event.key === 'Escape') { event.preventDefault(); if (window.TepkimeArenasi) window.TepkimeArenasi.dispatch('cancelExperimentSafety'); return; }
    if (event.key !== 'Tab') return;
    var controls = Array.prototype.filter.call(dialog.querySelectorAll('button:not(:disabled),[role="checkbox"][tabindex="0"]'),function(el) { return el.getClientRects().length; });
    var first = controls[0], last = controls[controls.length-1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  });
  window.MebiExperiment = { reading:reading, readingHTML:readingHTML, wireReadings:wireReadings, setReadingDraft:setReadingDraft, submitReading:submitReading, needsInitialReading:needsInitialReading, needsFinalReading:needsFinalReading, parseReading:parseReading, defaults:DEFAULTS, initialAmount:initialAmount, reset:reset, get:get, sample:sample, request:request, accept:accept,
    allSafetyChecked:allSafetyChecked, toggleSafetyItem:toggleSafetyItem, toggleAllSafetyItems:toggleAllSafetyItems, syncSafetyDOM:syncSafetyDOM, dockSafety:dockSafety,
    startManual:startManual, scrub:scrub, release:release, startAuto:startAuto, park:park, advance:advance,
    quantities:quantities, conditionEditable:conditionEditable, replayState:replayState, temperature:temperature, cardHTML:cardHTML, actionsHTML:actionsHTML, pourCardHTML:pourCardHTML, liveCardHTML:liveCardHTML, liveProgress:liveProgress, tickLive:tickLive, reviewCardHTML:reviewCardHTML, updateReviewCard:updateReviewCard, REPLAY_SECONDS:REPLAY_SECONDS, safetyHTML:safetyHTML, paint:paint, wire:wire };
})(window);
