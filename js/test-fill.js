/* DEVELOPMENT ONLY: remove this file and its <script> line in index.html before the site goes
   to teachers or is published (`node scripts/release-check.cjs` fails while it is still loaded).
   T (outside a text field) or Alt+T (anywhere) fills the open learning card with short, correct
   answers written the way a student would, specific to the chosen reaction. On a phone (no keyboard)
   a long press (0,7 s) on the stage bar does the same: the "Adım n/5" strip, or the stepper.
   It never saves or moves to the next stage; the card's own buttons do that. No button is drawn. */
(function(window, document) {
  'use strict';

  function app() { return window.TepkimeArenasi; }
  function num(v) { return Number(v).toLocaleString('tr-TR', { minimumFractionDigits:1, maximumFractionDigits:1 }); }
  function list(words) { return words.length < 2 ? words.join('') : words.slice(0, -1).join(', ') + ' ve ' + words[words.length - 1]; }
  function cap(text) { return text.charAt(0).toLocaleUpperCase('tr') + text.slice(1); }
  function reagent(id) { return window.MebiData.getReagent(id); }

  /* ---------- What the reaction card says, in a student's words ---------- */
  function gasName(rx) { var m = /([A-Z][A-Za-z₀-₉]*)\(g\)/.exec(rx.products || ''); return m ? m[1] : 'gaz'; }
  // Product terms keep formula brackets such as Cu(OH)₂; only state/notes brackets are dropped.
  function terms(text) { return String(text || '').split(/\s\+\s|;/).map(function(t) { return t.trim(); }).filter(Boolean); }
  function formulaOf(term) { return term.replace(/\((?![A-Z][A-Za-z₀-₉]*\))[^)]*\)/g, '').replace(/[↑↓·]/g, '').trim().replace(/^\d+/, '').split(/\s/)[0]; }
  function solid(rx) {
    var t = terms(rx.products).find(function(x) { return x.indexOf('(k)') > -1; });
    if (!t) return null;
    var m = /\(k\)[↓]?(?:\s·\s(.*))?$/.exec(t);
    var color = (m && m[1] || '').replace(/\s*(çökeltisi|çökelti|tortu|yüzey|metalik gümüş|malahit)(?=\s|$)/g, '').trim();
    return { formula: formulaOf(t.slice(0, t.indexOf('(k)'))), color: color };
  }
  function solutionColor(rx) {
    var t = terms(rx.products).find(function(x) { return /·\s\S+ çözelti$/.test(x); });
    return t ? { formula: formulaOf(t), color: /·\s(\S+) çözelti$/.exec(t)[1] } : null;
  }
  function ionicSides(rx) {
    // The first net equation only (carbonate cards list two proton-transfer steps).
    var eq = String(rx.netIonic || rx.eq || '').split(';')[0];
    var parts = eq.split(/—\[[^\]]*\]→|→|⇌/);
    if (parts.length < 2) return null;
    function side(text) {
      var list = text.split(/\s\+\s/).map(formulaOf).filter(Boolean);
      var noWater = list.filter(function(t) { return t !== 'H₂O'; });
      return noWater.length ? noWater : list;
    }
    return { left: side(parts[0]), right: side(parts[1]) };
  }
  function solidReagent(state) {
    var r = [reagent(state.selectedSlot1), reagent(state.selectedSlot2)].filter(function(x) { return x && x.solid; });
    return r;
  }
  function isMetal(rx) { return !!rx.solidLabel; }
  function hasCopper(state) { return state.selectedSlot1 === 'Cu(NO3)2' || state.selectedSlot2 === 'Cu(NO3)2'; }

  function predictionReasons(state) {
    var rx = state.activeReaction, out = window.MebiPrediction.outcomes(rx), s = solid(rx), sol = solutionColor(rx);
    var none = rx.typeCategory === 'none', solids = solidReagent(state);
    var noSolid = !none ? 'Ürünler suda çözünür, katı oluşmaz.'
      : solids.length === 2 ? 'İki katı yalnızca karışır, yeni katı oluşmaz.'
      : solids.length && solids[0].id === 'CaCO3' ? 'CaCO₃ zaten katı; yeni katı oluşmaz.'
      : 'İyonlar suda çözünmüş kalır, yeni katı oluşmaz.';
    // Without a reaction a temperature change comes from dissolving the solid (teacher review).
    var dissolving = none && solids.length ? solids[0].f + ' çözünürken ısı ' : '';
    return {
      gas: out.gas ? gasName(rx) + ' gazı oluşur, kabarcık görürüm.' : none ? 'Tepkime beklemiyorum, gaz çıkmaz.' : 'Ürünlerde gaz yok, kabarcık beklemem.',
      precipitate: out.precipitate
        ? (isMetal(rx) ? 'Ag⁺ iyonları indirgenir, gümüş katısı oluşur.' : (s ? s.formula : 'Ürün') + ' suda az çözünür, çökelti oluşur.')
        : noSolid,
      color: out.color
        ? (isMetal(rx) ? 'Gri-siyah gümüş oluşur, renk değişir.'
          : s && s.color && out.colorWhere.indexOf('precipitate') > -1 ? cap(s.color) + ' renkli ' + s.formula + ' oluşur, renk değişir.'
          : sol ? sol.formula + ' oluşur, çözelti ' + sol.color + ' olur.' : 'Renkli yeni bir madde oluşur, çözeltinin rengi değişir.')
        : hasCopper(state) ? 'Mavi renk korunur, yeni renk oluşmaz.' : 'Renkli yeni bir madde oluşmaz.',
      temp: out.temp === 'up' ? (dissolving ? dissolving + 'verir, sıcaklık artar.' : 'Tepkime ısı verir, sıcaklık artar.')
        : out.temp === 'down' ? (dissolving ? dissolving + 'alır, sıcaklık düşer.' : 'Tepkime ısı alır, sıcaklık düşer.')
        : 'Isı değişimi küçük, belirgin değişmez.'
    };
  }
  function fillPrediction(state) {
    var P = window.MebiPrediction, out = P.outcomes(state.activeReaction), reasons = predictionReasons(state);
    P.questions.forEach(function(item) {
      P.setChoice(state, item.key + ':' + (item.key === 'temp' ? out.temp : out[item.key] ? 'yes' : 'no'));
      P.setReason(state, item.key, reasons[item.key]);
    });
    return true;
  }

  function observedTemp(state) {
    var rx = state.activeReaction, T = window.MebiData.temperature || { noticeable: 1 };
    var d = Number(state.currentTemp) - Number(rx.tempInit);
    return Math.abs(d) < T.noticeable ? 'flat' : d > 0 ? 'up' : 'down';
  }
  // Job 4: thermometer readings. In the pour card the initial value is typed (not saved); a card
  // opened without readings (tests that skip the pour) gets both, as read off the display.
  function fillReading(state, which) {
    var E = window.MebiExperiment, v = which === 'initial' ? state.activeReaction.tempInit : state.currentTemp;
    return E.setReadingDraft(state, which, num(v));
  }
  function ensureReadings(state) {
    var r = window.MebiExperiment.reading(state), stamp = new Date().toISOString();
    if (!r.initial) r.initial = { value: Math.round(Number(state.activeReaction.tempInit) * 10) / 10, display: Number(state.activeReaction.tempInit), tries: 1, at: stamp };
    if (!r.final) r.final = { value: Math.round(Number(state.currentTemp) * 10) / 10, display: Number(state.currentTemp), tries: 1, at: stamp };
  }
  function fillObservation(state) {
    var O = window.MebiObservation, o = O.get(state), rx = state.activeReaction;
    if (o.tab === 'compare' && o.record) return O.setReflection(state, reflection(state, o.record));
    ensureReadings(state);
    var out = window.MebiPrediction.outcomes(rx), temp = observedTemp(state), s = solid(rx);
    ['gas', 'precipitate', 'color'].forEach(function(key) { O.setChoice(state, key + ':' + (out[key] ? 'yes' : 'no')); });
    O.setChoice(state, 'temp:' + temp);
    if (out.color) (out.colorWhere.length ? out.colorWhere : ['solution']).forEach(function(w) { O.setChoice(state, 'colorWhere:' + w); });
    var seen = [];
    if (out.precipitate) seen.push(cap((s && s.color ? s.color + ' ' : '') + (isMetal(rx) ? 'metalik katı oluştu.' : 'çökelti oluştu.')));
    if (out.color && !(out.precipitate && out.colorWhere.indexOf('precipitate') > -1)) seen.push('Çözeltinin rengi değişti.');
    if (out.gas) seen.push('Kabarcık çıktı.');
    if (!seen.length) seen.push('Gaz, katı ya da renk değişimi görmedim.');
    var rd = window.MebiExperiment.reading(state), t0 = rd.initial.value, t1 = rd.final.value;
    seen.push(temp === 'flat' ? 'Sıcaklık ' + num(t0) + ' → ' + num(t1) + ' °C, belirgin değişmedi.' : 'Sıcaklık ' + num(t0) + ' °C’den ' + num(t1) + ' °C’ye ' + (temp === 'up' ? 'çıktı.' : 'düştü.'));
    return O.setNote(state, seen.join(' '));
  }
  function reflection(state, record) {
    var prediction = record.prediction && record.prediction.answers || {}, answers = record.answers || {};
    var names = { gas: 'gaz', precipitate: 'çökelti', color: 'renk', temp: 'sıcaklık' }, wrong = [];
    Object.keys(names).forEach(function(key) {
      var p = prediction[key] && prediction[key].choice, a = answers[key];
      if (key === 'temp' && !p && prediction.tempRise) p = prediction.tempRise.choice === 'yes' ? 'up' : prediction.tempFall && prediction.tempFall.choice === 'yes' ? 'down' : 'flat';
      if (p && a && p !== 'unsure' && p !== a) wrong.push(names[key]);
    });
    return wrong.length ? cap(list(wrong)) + ' tahminim gözlemimle uyuşmadı; ürünleri yeniden düşüneceğim.' : 'Tahminlerim gözlemimle uyumlu çıktı.';
  }

  function explanationText(state) {
    var rx = state.activeReaction, record = state.observation.record, answers = record.answers || {}, s = solid(rx);
    var seen = [];
    if (answers.precipitate === 'yes') seen.push(isMetal(rx) ? 'gri-siyah katı' : (s && s.color ? s.color + ' ' : '') + 'çökelti');
    if (answers.gas === 'yes') seen.push('kabarcık');
    if (answers.color === 'yes' && !(answers.precipitate === 'yes' && s && s.color)) seen.push('renk değişimi');
    if (answers.temp === 'up' || answers.tempRise === 'yes') seen.push('sıcaklık artışı');
    if (answers.temp === 'down' || answers.tempFall === 'yes') seen.push('sıcaklık düşüşü');
    if (rx.typeCategory === 'none') {
      var sc = window.MebiNonReaction && window.MebiNonReaction.scenario(state);
      var solids = solidReagent(state), f = solids.length ? solids[0].f : 'katı';
      return 'Gözlemimde gaz, katı ya da renk değişimi görmedim. Bu, bu koşullarda belirgin bir kimyasal değişim göstergesi olmadığını gösteriyor; tepkimenin hiç olmadığını kanıtlamaz. Tanecik düzeyinde ' +
        (sc && sc.mode === 'dissolution' ? f + ' suda çözünüp iyonlarına ayrıldı.'
          : sc && sc.mode === 'dry' ? 'iki katı yalnızca karıştı.'
          : sc && sc.after.some(function(t) { return t.phase === 'solid'; }) ? f + ' çözünmeden suda dağıldı, iyonlar suda kaldı.'
          : 'iyonlar suda karışık hâlde kaldı.');
    }
    var dT = Number(state.currentTemp) - Number(rx.tempInit);
    var sides = ionicSides(rx), text = 'Gözlemimde ' + (seen.length ? list(seen) + ' gördüm.'
      : 'gaz, katı ya da renk değişimi görmedim' + (Math.abs(dT) >= 0.3 ? '; sıcaklık biraz ' + (dT > 0 ? 'arttı.' : 'düştü.') : '.'));
    // Carbonate cards show the first proton step; the bubbles seen still come from CO₂.
    if (sides && answers.gas === 'yes' && sides.right.indexOf(gasName(rx)) < 0) sides.right.push(gasName(rx));
    if (sides) text += ' ' + list(sides.left) + ' tanecikleri yeniden düzenlenip ' + list(sides.right) + ' oluştu.';
    if (rx.catalyst) text += ' ' + rx.catalyst.split(/\s/)[0].replace(/\(.*$/, '') + ' harcanmadı.';
    else if (rx.spectators) text += ' ' + list(String(rx.spectators).replace(/\(.*?\)/g, '').split(/,\s*/).map(function(t) { return t.trim(); }).filter(Boolean)) + ' değişmedi.';
    return text + ' Atomlar korunur.';
  }
  function fillExplanation(state) {
    var E = window.MebiExplanation;
    if (!E.eligible(state)) return false;
    var draft = E.get(state);
    draft.changeType = state.activeReaction.typeCategory === 'none' ? 'physical' : 'chemical';
    draft.html = explanationText(state).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    // Job 5: Kanıt = every finding in the record; Tanecik = spectators/catalyst kept, the rest changed.
    if (E.evidenceOptions) draft.picks = E.evidenceOptions(state).map(function(o) { return o[0]; }).filter(function(k, i, all) { return all.indexOf(k) === i; });
    if (E.particles) {
      var rx = state.activeReaction, still = String(rx.spectators || '') + ' ' + String(rx.catalyst || '');
      draft.particles = {};
      E.particles(state).forEach(function(p) { draft.particles[p.key] = still.indexOf(p.label) > -1 ? 'kept' : 'changed'; });
    }
    draft.message = ''; draft.error = false; draft.info = false;
    E.persist(state);
    return true;
  }

  function gcd(a, b) { while (b) { var t = b; b = a % b; a = t; } return a; }
  function fillModel(state) {
    var M = window.MebiModel;
    if (!M.canEnter(state)) return false;
    var N = window.MebiNonReaction, sc = N && N.scenario(state);
    if (sc) {
      var d = N.get(state), v;
      d.terms = sc.after.map(function(t) { return { kind: t.kind, phase: t.phase, count: t.count }; });
      d.view = 'compare'; d.pairs = []; d.checked = false; d.saved = false; d.error = false; d.message = '';
      d.decision = 'no';
      v = N.validate(state); d.interpretation = v.expectedInterpretation;
      d.reason = 'Önce ve sonra aynı tanecikler var; atomlar ve yük korunuyor; belirgin yeni ürün göstergesi yok.';
      N.persist(state);
      return true;
    }
    var draft = M.get(state), data = M.data(state);
    if (!data) return false;
    if (draft.subView === 'equation') {
      var recipe = data.model && data.model.recipe;
      if (!recipe || !recipe.consume) return false;
      var left = Object.keys(recipe.consume).map(function(k) { return { kind: k, coeff: recipe.consume[k] }; });
      var right = (recipe.produce || []).map(function(e) { return { kind: e[0], coeff: e[1] }; });
      var g = left.concat(right).reduce(function(n, t) { return gcd(n, t.coeff); }, 0) || 1;
      left.concat(right).forEach(function(t) { t.coeff /= g; });
      draft.equationDraft = { reactants: left, products: right };
      draft.equationFeedback = { message: '', error: false }; draft.equationSaved = false;
      M.persist(state);
      return true;
    }
    data.species.forEach(function(p) {
      M.assign(state, p.key || p.kind, p.role);
      if (p.role === 'reactant' && M.amountAsked && M.amountAsked(p)) M.setAmount(state, p.key || p.kind, M.amountTruth(p));
    });
    return true;
  }

  function target(state) {
    if (!state || !state.activeReaction) return null;
    if (state.screen === 'lab') {
      if ((state.labStep === 'predict' || state.labStep === 'predictionSaved') && !window.MebiPrediction.started(state)) return 'prediction';
      var E = window.MebiExperiment;
      if (state.labStep === 'ready' && E.needsInitialReading(state)) return 'readInitial';
      if (state.labStep === 'observed' && E.needsFinalReading(state) && E.reading(state).initial && window.MebiObservation.get(state).labVisible) return 'readFinal';
      if (window.MebiObservation.editable(state)) return 'observation';
      return null;
    }
    if (state.screen === 'card' && window.MebiExplanation.eligible(state)) return 'explanation';
    if (state.screen === 'model' && window.MebiModel.canEnter(state)) return 'model';
    return null;
  }
  var FILL = { prediction: fillPrediction, readInitial: function(s) { return fillReading(s, 'initial'); }, readFinal: function(s) { return fillReading(s, 'final'); }, observation: fillObservation, explanation: fillExplanation, model: fillModel };
  var LABEL = { prediction: 'Tahmin', readInitial: 'İlk sıcaklık', readFinal: 'Son sıcaklık', observation: 'Gözlem', compare: 'Karşılaştırma', explanation: 'Açıklama', model: 'Model' };
  // Returns the filled card's name, or '' when no card can be filled here.
  function fill() {
    var A = app(), state = A && A.state, which = target(state);
    if (!which) return '';
    var name = which === 'observation' && window.MebiObservation.get(state).tab === 'compare' ? 'compare' : which;
    if (!FILL[which](state)) return '';
    A.render(false);
    return LABEL[name];
  }

  // A short note in the corner, since nothing on screen shows the shortcut.
  var toast = null, toastTimer = 0;
  function notify(text) {
    if (!toast) {
      toast = document.createElement('div');
      toast.setAttribute('role', 'status');
      toast.style.cssText = 'position:fixed;left:16px;bottom:16px;z-index:2147483000;padding:8px 14px;border-radius:999px;border:2px dashed #d97706;background:#fffbeb;color:#92400e;font:700 12.5px/1.2 system-ui,sans-serif;box-shadow:0 6px 18px -8px rgba(146,64,14,.5);pointer-events:none;transition:opacity .25s';
      document.body.appendChild(toast);
    }
    toast.textContent = text; toast.style.opacity = '1';
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function() { toast.style.opacity = '0'; }, 1600);
  }
  function typing(el) { return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)); }
  window.addEventListener('keydown', function(e) {
    if (e.code !== 'KeyT' || e.repeat || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (!e.altKey && typing(document.activeElement)) return;
    var name = fill();
    if (!name && !e.altKey) return;
    e.preventDefault();
    notify(name ? 'Test: ' + name + ' dolduruldu' : 'Test: doldurulacak kart yok');
  }, true);

  // Phones: a long press on the stage bar fills the card. The press does not open the menu or
  // change the step: the click that follows it is swallowed, and the long-press menu is held back.
  var PRESS = '#mebiHeaderRecall, #mebiStageHeader .mebi-stepper', HOLD = 700, press = null, swallow = false;
  var hold = document.createElement('style');
  hold.textContent = '#mebiHeaderRecall, #mebiStageHeader .mebi-stepper { -webkit-touch-callout:none; -webkit-user-select:none; user-select:none; }';
  (document.head || document.documentElement).appendChild(hold);
  function endPress() { if (press) { window.clearTimeout(press.timer); press = null; } }
  window.addEventListener('pointerdown', function(e) {
    var bar = e.target.closest && e.target.closest(PRESS);
    if (!bar || e.button > 0) return;
    endPress();
    press = { x: e.clientX, y: e.clientY, timer: window.setTimeout(pressed, HOLD) };
  }, true);
  function pressed() {
    endPress(); swallow = true;
    var name = fill();
    if (navigator.vibrate) navigator.vibrate(30);
    notify(name ? 'Test: ' + name + ' dolduruldu' : 'Test: doldurulacak kart yok');
  }
  window.addEventListener('pointermove', function(e) { if (press && Math.abs(e.clientX - press.x) + Math.abs(e.clientY - press.y) > 12) endPress(); }, true);
  ['pointerup', 'pointercancel'].forEach(function(t) { window.addEventListener(t, function() {
    endPress();
    // A touch long press may end without a click: then the next ordinary tap must still work.
    if (swallow) window.setTimeout(function() { swallow = false; }, 400);
  }, true); });
  window.addEventListener('click', function(e) {
    if (!swallow) return;
    swallow = false;
    if (e.target.closest && e.target.closest(PRESS)) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  // Android opens its long-press menu (about 0,5 s) before the timer and then cancels the press:
  // that menu is the long press itself.
  window.addEventListener('contextmenu', function(e) {
    if (!(e.target.closest && e.target.closest(PRESS))) return;
    if (press || swallow) e.preventDefault();
    if (press) pressed();
  }, true);

  window.MebiTestFill = { fill: fill, target: target, predictionReasons: predictionReasons, explanationText: explanationText };
})(window, document);
