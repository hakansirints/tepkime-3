/* Student observations belong to an attempt, independently of model outcomes. */
(function(window) {
  'use strict';
  var STORAGE_KEY = 'tepkime_arenasi_observations_v1';
  var serial = 0;
  var choices = [{ value:'yes', label:'Gözledim', glyph:'✓' }, { value:'no', label:'Gözlemedim', glyph:'✕' }, { value:'unsure', label:'Emin Değilim', glyph:'?' }];
  // Temperature is one question, as in the prediction card: the student reads the thermometer once.
  // The record still stores tempRise / tempFall (derived) for the explanation and older records.
  var tempChoices = [{ value:'up', label:'Arttı', short:'Arttı', glyph:'↑' }, { value:'down', label:'Azaldı', short:'Azaldı', glyph:'↓' },
    { value:'flat', label:'Belirgin değişmedi', short:'Belirgin değişmedi', glyph:'≈' }, { value:'unsure', label:'Emin Değilim', short:'Emin değilim', glyph:'?' }];
  var CHOICE = /^(yes|no|unsure)$/, TEMP_CHOICE = /^(up|down|flat|unsure)$/;
  // Follow-up to a seen colour change: where it was seen. Solution and precipitate may both be chosen;
  // "Emin değilim" stands alone. Asked only when the colour row is "Gözledim".
  var WHERE = [{ value:'solution', label:'Çözeltinin rengi', short:'çözeltide', title:'Sıvının kendi rengi değişti' },
    { value:'precipitate', label:'Renkli çökelti oluştu', short:'renkli çökelti', title:'Beyaz olmayan bir katı oluştu' },
    { value:'unsure', label:'Emin değilim', short:'yeri belirsiz', title:'Rengin nerede değiştiğinden emin değilim' }];
  var WHERE_VALUE = /^(solution|precipitate|unsure)$/;
  function whereOf(answers) { return answers && Array.isArray(answers.colorWhere) ? answers.colorWhere.filter(function(w) { return WHERE_VALUE.test(w); }) : []; }
  function whereNeeded(answers) { return answers && answers.color === 'yes'; }
  function whereText(answers, state) {
    var list = whereOf(answers), solid = !!(state && state.activeReaction && state.activeReaction.solidLabel);
    return WHERE.filter(function(w) { return list.indexOf(w.value) > -1; }).map(function(w) { return solid && w.value === 'precipitate' ? 'renkli katı' : w.short; }).join(' ve ');
  }
  // A pair whose new solid is not a precipitate (metallic Ag) names the row "Yeni katı oluşumu"
  // and the colour chip "Renkli katı"; the answer key stays `precipitate`.
  function solidRx(state) { var rx = state && state.activeReaction; return rx && rx.solidLabel ? rx : null; }
  function rowLabel(state, item) { if (item.key === 'gas') return 'Kabarcık'; var rx = item.key === 'precipitate' && solidRx(state); return rx ? rx.solidLabel : item.label; }
  function whereLabel(state, w) { return w.value === 'precipitate' && solidRx(state) ? 'Renkli katı oluştu' : w.label; }
  function items() { return window.MebiPrediction.items; }
  // Teacher review: the solid is asked twice, during mixing and at the end. The second question belongs to
  // the observation only; in the comparison it is shown inside the solid's row.
  var END_ROW = { key:'solidEnd', label:'Kalan katı', detail:'Deney sonunda katı kaldı mı?', icon:'precipitate' };
  function predictionRows() { return window.MebiPrediction.questions; }
  function rows() { var q = predictionRows(), at = q.findIndex(function(item) { return item.key === 'precipitate'; }) + 1; return q.slice(0, at).concat([END_ROW], q.slice(at)); }
  function endText(answers) { var v = answers && answers.solidEnd; return v === 'yes' ? 'sonda katı vardı' : v === 'no' ? 'sonda katı kalmadı' : v === 'unsure' ? 'son durumdan emin değil' : ''; }
  function copy(value) { return JSON.parse(JSON.stringify(value)); }
  function esc(value) { return String(value == null ? '' : value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  function empty() { var answers = { temp:null, solidEnd:null }; items().forEach(function(item) { answers[item.key] = null; }); return answers; }
  // Single temperature answer; older records (two rows) are read back from tempRise / tempFall.
  function tempOf(answers) {
    if (!answers) return null;
    if (TEMP_CHOICE.test(answers.temp)) return answers.temp;
    var rise = answers.tempRise, fall = answers.tempFall;
    if (rise === 'yes') return 'up';
    if (fall === 'yes') return 'down';
    if (rise === 'no' && fall === 'no') return 'flat';
    if (CHOICE.test(rise) && CHOICE.test(fall)) return 'unsure';
    return null;
  }
  function deriveTemp(answers) {
    var map = { up:['yes','no'], down:['no','yes'], flat:['no','no'], unsure:['unsure','unsure'] }[answers.temp];
    if (map) { answers.tempRise = map[0]; answers.tempFall = map[1]; }
  }
  function answered(answers, key) { return key === 'temp' ? !!tempOf(answers) : CHOICE.test(answers[key]) && (key !== 'color' || !whereNeeded(answers) || whereOf(answers).length > 0); }
  // One row per question for read-only evidence chips (explanation card): short name, glyph and answer.
  var SHORT = { gas:'Kabarcık', precipitate:'Yeni katı', solidEnd:'Kalan katı', color:'Renk', temp:'Sıcaklık' };
  function answerSummary(record, state) {
    var answers = record && record.answers;
    if (!answers) return [];
    return rows().map(function(item) {
      var temp = item.key === 'temp', value = temp ? tempOf(answers) : answers[item.key];
      var choice = (temp ? tempChoices : choices).find(function(c) { return c.value === value; });
      var brief = !choice ? 'yanıt yok' : temp ? choice.short.toLocaleLowerCase('tr-TR') : { yes:'gördüm', no:'görmedim', unsure:'emin değil' }[value];
      if (item.key === 'color' && value === 'yes' && whereText(answers)) brief += ' · ' + whereText(answers, state);
      var solid = item.key === 'precipitate' && solidRx(state);
      return { key:item.key, label:rowLabel(state, item), short:SHORT[item.key] || item.label, value:value || 'none', glyph:choice ? choice.glyph : '–', answer:choice ? choice.label : 'Yanıt yok', brief:brief };
    });
  }
  function tempChoiceLabel(value) { var c = tempChoices.find(function(choice) { return choice.value === value; }); return c ? c.label : 'Yanıt yok'; }
  function reset(state) {
    state.observation = { attemptId:window.crypto && window.crypto.randomUUID ? window.crypto.randomUUID() : Date.now() + '-observation-' + (++serial),
      answers:empty(), note:'', record:null, tab:'observe', labVisible:false, keyOpen:false, reasonsOpen:false, whyShown:{}, reflection:'', savedReflection:'', reflectionSaved:false, reviseReason:'', message:'', storageError:false, errors:{ rows:{}, note:false } };
    return state.observation;
  }
  function validRecord(record) {
    return record && record.version === 1 && typeof record.id === 'string' && typeof record.predictionId === 'string' &&
      typeof record.createdAt === 'string' && isFinite(Date.parse(record.createdAt)) && Array.isArray(record.pair) && record.pair.length === 2 &&
      record.pair.every(function(id) { return !!window.MebiData.getReagent(id); }) &&
      record.answers && items().every(function(item) { return /^(yes|no|unsure)$/.test(record.answers[item.key]); }) &&
      typeof record.note === 'string' && record.note.trim().length > 0 && record.note.length <= 400 &&
      record.prediction && record.prediction.id === record.predictionId && record.prediction.answers &&
      items().every(function(item) { var a = record.prediction.answers[item.key]; return a && /^(yes|no|unsure)$/.test(a.choice) && typeof a.reason === 'string'; }) &&
      record.temperature && typeof record.temperature.initial === 'number' && isFinite(record.temperature.initial) &&
      typeof record.temperature.final === 'number' && isFinite(record.temperature.final);
  }
  function readEntries() {
    var entries = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '[]');
    if (!Array.isArray(entries)) throw new Error('Invalid observation records');
    return entries.filter(function(entry) { return entry && validRecord(entry.record); });
  }
  function applyEntry(observation, entry) {
    observation.record = copy(entry.record); observation.answers = copy(entry.record.answers); observation.note = entry.record.note;
    if (!observation.answers.temp) observation.answers.temp = tempOf(observation.answers);
    observation.reflection = typeof entry.reflection === 'string' ? entry.reflection.slice(0,400) : '';
    observation.savedReflection = observation.reflection; observation.reflectionSaved = !!entry.reflectionUpdatedAt;
    observation.keyOpen = !!entry.keyOpenedAt;
    observation.reasonsOpen = !!entry.reasonsOpenedAt;
  }
  function get(state) {
    var observation = state.observation || reset(state);
    // A restored navigation snapshot cannot replace an already saved first record.
    if (!observation.record) {
      try { var entry = readEntries().find(function(entry) { return entry.record.id === observation.attemptId; }); if (entry) applyEntry(observation, entry); } catch (error) {}
    }
    return observation;
  }
  function canObserve(state) {
    return state.screen === 'lab' && state.labStep === 'observed' && state.poured && state.experiment && state.experiment.transfer >= 1 &&
      state.predictionRecord && state.predictionRecord.startedAt && state.activeReaction;
  }
  function editable(state) { return !!canObserve(state); }
  function complete(state) { var o = get(state); return rows().filter(function(item) { return answered(o.answers, item.key); }).length; }
  function setChoice(state, value) {
    if (!editable(state)) return false;
    var parts = String(value).split(':'), o = get(state);
    if (parts[0] === 'temp') {
      if (!TEMP_CHOICE.test(parts[1])) return false;
      o.answers.temp = parts[1]; deriveTemp(o.answers);
    } else if (parts[0] === 'colorWhere') {
      // Toggle; "unsure" clears the other two and the other two clear "unsure".
      if (!WHERE_VALUE.test(parts[1]) || !whereNeeded(o.answers)) return false;
      var list = whereOf(o.answers), at = list.indexOf(parts[1]);
      if (at > -1) list.splice(at, 1);
      else list = parts[1] === 'unsure' ? ['unsure'] : list.filter(function(w) { return w !== 'unsure'; }).concat([parts[1]]);
      o.answers.colorWhere = list;
      if (o.errors && o.errors.rows) delete o.errors.rows.color;
      o.message = ''; return true;
    } else {
      if ((parts[0] !== 'solidEnd' && !items().some(function(item) { return item.key === parts[0]; })) || !CHOICE.test(parts[1])) return false;
      o.answers[parts[0]] = parts[1];
      if (parts[0] === 'color' && parts[1] !== 'yes') delete o.answers.colorWhere;
      // Older callers may still set the two temperature rows; they cannot both be "yes".
      if (parts[0] === 'tempRise' && parts[1] === 'yes' && o.answers.tempFall === 'yes') o.answers.tempFall = null;
      if (parts[0] === 'tempFall' && parts[1] === 'yes' && o.answers.tempRise === 'yes') o.answers.tempRise = null;
      if (/^temp/.test(parts[0])) { o.answers.temp = null; o.answers.temp = tempOf(o.answers); }
    }
    if (o.errors && o.errors.rows) delete o.errors.rows[/^temp/.test(parts[0]) ? 'temp' : parts[0]];
    o.message = ''; return true;
  }
  function setNote(state, value) {
    if (!editable(state)) return false;
    var o = get(state);
    o.note = String(value).slice(0,400);
    if (o.note.trim() && o.errors) o.errors.note = false;
    o.message = ''; return true;
  }
  function writeEntry(state, reflectionOnly) {
    var o = get(state);
    try {
      var entries = readEntries(), index = entries.findIndex(function(entry) { return entry.record.id === o.record.id; });
      var entry = index < 0 ? { record:copy(o.record), reflection:'', reflectionUpdatedAt:null } : entries[index];
      if (reflectionOnly === 'key') { entry.keyOpenedAt = entry.keyOpenedAt || new Date().toISOString(); }
      else if (reflectionOnly === 'reasons') { entry.keyOpenedAt = entry.keyOpenedAt || new Date().toISOString(); entry.reasonsOpenedAt = entry.reasonsOpenedAt || new Date().toISOString(); }
      else if (reflectionOnly) { entry.reflection = o.reflection.trim(); entry.reflectionUpdatedAt = new Date().toISOString(); }
      else { entry.record = copy(o.record); }
      if (index < 0) entries.push(entry); else entries[index] = entry;
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries)); o.storageError = false;
    } catch (error) { o.storageError = true; }
  }
  function save(state) {
    if (!editable(state)) return false;
    var o = get(state);
    o.errors = { rows:{}, note:false };
    rows().forEach(function(item) {
      if (!answered(o.answers, item.key)) o.errors.rows[item.key] = true;
    });
    if (!o.note.trim()) o.errors.note = true;
    if (!o.answers.temp) o.answers.temp = tempOf(o.answers);
    deriveTemp(o.answers);
    if (whereNeeded(o.answers) && !whereOf(o.answers).length && rows().every(function(item) { return item.key === 'color' || answered(o.answers, item.key); })) { o.message = 'Renk nerede değişti? Çözeltinin rengi, renkli çökelti ya da Emin değilim seçeneğini işaretle.'; return false; }
    if (complete(state) !== rows().length) { o.message = 'Her belirti için bir gözlem seçeneği belirle. Emin Değilim geçerli bir yanıttır.'; return false; }
    if (!o.note.trim()) { o.message = 'Gördüğün bulguyu anlatan kısa bir gözlem notu ekle.'; return false; }
    if (o.answers.tempRise === 'yes' && o.answers.tempFall === 'yes') { o.message = 'Son sıcaklık ilk sıcaklıktan hem yüksek hem düşük olamaz. Sıcaklık gözlemlerini gözden geçir.'; return false; }
    // Job 4: the student's own thermometer readings are part of the record (the simulation's values stay
    // alongside them for the scientific observation).
    var read = studentReadings(state);
    if (!read) { o.message = 'İlk ve son sıcaklığı termometreden oku ve masadaki kartta kaydet.'; return false; }
    var temperature = { initial:Number(state.activeReaction.tempInit), final:Number(state.currentTemp), read:read };
    if (!isFinite(temperature.initial) || !isFinite(temperature.final)) { o.message = 'Sıcaklık verisi henüz hazır değil.'; return false; }
    if (state.activeReaction.temperatureEstimated) temperature.estimated = true;
    // Teacher review (feedback for learning): the first record is kept. A later change is stored as a
    // revision; once the scientific observation has been seen, the change needs a short reason.
    var prev = o.record, changed = !!prev && (JSON.stringify(prev.answers) !== JSON.stringify(o.answers) || prev.note !== o.note.trim());
    var reason = String(o.reviseReason || '').trim();
    if (changed && o.keyOpen && !reason) { o.errors.reason = true; o.message = 'Bilimsel gözlemi gördükten sonra gözlemini düzeltiyorsun. Deneyde neyi yeniden incelediğini ve neden düzelttiğini kısaca yaz.'; return false; }
    o.record = { version:1, id:o.attemptId, predictionId:state.predictionRecord.id, pair:[state.selectedSlot1,state.selectedSlot2],
      createdAt:(o.record && o.record.createdAt) || new Date().toISOString(), answers:copy(o.answers), note:o.note.trim(), temperature:temperature,
      quantities:copy(window.MebiExperiment.quantities(state)), conditions:copy(window.MebiExperiment.defaults), reactionCondition:state.activeReaction.condition || null, prediction:copy(state.predictionRecord) };
    if (prev && changed) {
      o.record.revisions = (prev.revisions || []).concat([{ answers:copy(prev.answers), note:prev.note, savedAt:prev.updatedAt || prev.createdAt, reason:prev.reviseReason || '' }]);
      o.record.updatedAt = new Date().toISOString(); if (reason) o.record.reviseReason = reason;
    } else if (prev) {
      if (prev.revisions) o.record.revisions = copy(prev.revisions);
      if (prev.updatedAt) o.record.updatedAt = prev.updatedAt; if (prev.reviseReason) o.record.reviseReason = prev.reviseReason;
    }
    o.reviseReason = ''; o.errors.reason = false;
    o.note = o.record.note; o.message = ''; writeEntry(state, false); return true;
  }
  function setTab(state, tab) {
    if (!canObserve(state) || (tab !== 'observe' && tab !== 'compare')) return false;
    var o = get(state);
    if (tab === 'compare') {
      if (!save(state)) return false;
    }
    o.tab = tab;
    return true;
  }
  function showLab(state, visible) { if (!canObserve(state)) return false; get(state).labVisible = !!visible; return true; }
  function setReviseReason(state, value) { if (!editable(state) || !get(state).record) return false; var o = get(state); o.reviseReason = String(value).slice(0,300); if (o.reviseReason.trim() && o.errors) o.errors.reason = false; o.message = ''; return true; }
  function setReflection(state, value) { if (!canObserve(state) || !get(state).record) return false; var o = get(state); o.reflection = String(value).slice(0,400); o.reflectionSaved = false; o.message = ''; return true; }
  function saveReflection(state) {
    if (!canObserve(state) || !get(state).record) return false;
    var o = get(state); if (!o.reflection.trim()) { o.message = 'Not eklemek istersen düşünceni yaz; bu alanı boş bırakarak da devam edebilirsin.'; return false; }
    o.reflection = o.reflection.trim(); o.savedReflection = o.reflection; o.reflectionSaved = true; o.message = ''; writeEntry(state, true); return true;
  }
  // The scientific observation opens only after the student's own record is saved, so it cannot
  // shape that record; once opened it stays open for this attempt (stored with the record).
  function openKey(state) {
    // Also from the explanation step's "Tahminim ve Gözlemim" dialog: only a saved record is needed.
    if (!get(state).record) return false;
    var o = get(state); o.keyOpen = true; writeEntry(state, 'key'); return true;
  }
  // Job 3 · option A (teacher review): the "Neden?" reasons stay locked until the explanation is saved,
  // so they cannot answer the explanation question in advance. Then they stay open for this attempt.
  function openReasons(state) {
    if (!get(state).record) return false;
    var o = get(state); o.keyOpen = true; o.reasonsOpen = true; writeEntry(state, 'reasons'); return true;
  }
  // One reason is open at a time: "Neden?" opens a row's reason and closes the one that was open;
  // pressing it again closes it. Rows already read keep a ✓ on their button.
  function showReason(state, key) {
    var o = get(state);
    if (!o.reasonsOpen || !KEY_NAMES[key]) return false;
    o.whyShown = o.whyShown || {};
    if (o.whyOpen === key) o.whyOpen = '';
    else { o.whyOpen = key; o.whyShown[key] = true; }
    return true;
  }
  function openReasonKey(state) { var o = get(state); return o.whyOpen || ''; }
  var reasonCache = {};
  function reasonText(state, key) {
    var R = window.MebiReasons, id = state.selectedSlot1 + '|' + state.selectedSlot2 + '|' + (window.MebiData.reactionCondition(state.selectedSlot1, state.selectedSlot2) || '');
    if (!(id in reasonCache)) { try { reasonCache[id] = R && R.forPair ? R.forPair(state.selectedSlot1, state.selectedSlot2) : null; } catch (e) { reasonCache[id] = null; } }
    var set = reasonCache[id];
    return set && set.rows && set.rows[key] ? set.rows[key].text : '';
  }
  // { btn, box }: the button (or the lock) sits in the value column, an open reason spans the row.
  function whyParts(state, row) {
    var o = get(state), text = reasonText(state, row.key);
    if (!text) return { btn:'', box:'' };
    if (!o.reasonsOpen) return { btn:'<span class="key-why-lock">' + LOCK + 'Neden? · Açıklamanı kaydedince açılır</span>', box:'' };
    var open = o.whyOpen === row.key, read = !!(o.whyShown && o.whyShown[row.key]);
    return {
      btn:'<button type="button" class="key-why-btn' + (open ? ' is-open' : '') + (read ? ' is-read' : '') + '" data-action="showReason" data-arg="' + row.key + '" aria-expanded="' + open + '" aria-controls="keyWhy-' + row.key + '">' +
        (read ? '<span class="key-why-read" aria-label="okundu">✓</span>' : '') + 'Neden?<svg class="key-why-chev" viewBox="0 0 12 12" width="10" height="10" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button>',
      box:open ? '<span class="key-why' + (row.relation !== 'same' ? ' is-diff' : '') + '" id="keyWhy-' + row.key + '" tabindex="-1"><em>Neden?</em>' + esc(text) + '</span>' : ''
    };
  }
  // The open reason of one row, for the list that is already on the screen (app.js, showReason).
  function reasonBox(state, key) {
    var row = scienceKeyRows(state, get(state).record).filter(function(r) { return r.key === key; })[0];
    return row ? whyParts(state, row).box : '';
  }
  function capital(text) { return text.charAt(0).toLocaleUpperCase('tr-TR') + text.slice(1); }
  // The new solid as an observer describes it, read from the products ("PbI₂(k) · sarı çökelti"):
  // colour and kind only, without formula or substance names (those belong to the explanation).
  function solidLook(rx) {
    if (rx.solidDuring) return rx.solidDuring;
    var m = /\(k\)\s*·\s*([^+]+)/.exec(String(rx.products || ''));
    var look = m ? m[1].trim().replace(/;.*$/, '').replace(/\s*malahit çökeltisi/, ' çökelti').replace(/metalik gümüş/, 'metalik katı') : '';
    // A bare colour ("açık mavi") still needs its noun.
    if (look && !/(çökelti|çökeltisi|tortu|katı)$/.test(look)) look += ' çökelti';
    return look || 'katı';
  }
  // One row per sign: what a careful observer sees in this virtual experiment, the reading behind it,
  // and whether it differs from the student's own record. Same / different, never right / wrong.
  function scienceKeyRows(state, record) {
    var rx = state.activeReaction, D = window.MebiData, P = window.MebiPrediction, out = P.outcomes(rx);
    var where = D.colorWhere ? D.colorWhere(rx) : [], T = D.temperature || { noticeable:1 };
    var t = record.temperature, delta = Math.round((t.final - t.initial) * 10) / 10;
    var tempKey = D.isNoticeableTemperatureChange ? (D.isNoticeableTemperatureChange(delta) ? (delta > 0 ? 'up' : 'down') : 'flat') : (Math.abs(delta) >= T.noticeable ? (delta > 0 ? 'up' : 'down') : 'flat');
    var signed = (delta > 0 ? '+' : delta < 0 ? '−' : '') + number(Math.abs(delta)) + ' °C';
    var r1 = D.getReagent(state.selectedSlot1), r2 = D.getReagent(state.selectedSlot2);
    var dilution = rx.typeCategory === 'none' && r1 && r2 && !r1.solid && !r2.solid && (r1.id === 'Cu(NO3)2' || r2.id === 'Cu(NO3)2');
    // Teacher review: a colour change names the start and the end appearance.
    var start = [r1, r2].filter(Boolean).map(function(r) { return r.look || (r.solid ? 'beyaz toz' : 'renksiz çözelti'); });
    start = start.length === 2 && start[0] === start[1] ? 'iki ' + start[0] : start.join(' ve ');
    var end = rx.colorEnd || (where.indexOf('precipitate') > -1 ? solidLook(rx) : 'çözeltinin rengi değişir');
    // Teacher review: start, during mixing and end are named apart.
    var during = rx.solidTransient ? 'işlem sırasında ' + solidLook(rx) + '; ' : '';
    var colorText = !out.color ? (dilution ? 'Başlangıçta ' + start + '; deney sonunda daha açık mavi çözelti. Bu seyrelmedir; yeni bir renk oluşmaz.' : during ? 'Başlangıçta ' + start + '; ' + during + 'deney sonunda berrak, renksiz çözelti.' : 'Belirgin renk değişimi olmaz. Başlangıçta ' + start + '.') :
      rx.colorTransient ? 'Başlangıçta ' + start + '; işlem sırasında geçici, soluk sarımsı bir renk; deney sonunda bu renk kalmaz.' :
      'Başlangıçta ' + start + '; ' + during + 'deney sonunda ' + end + '.';
    var solidText = out.precipitate ? (rx.solidTransient ? 'Karıştırma sırasında ' + solidLook(rx) + ' oluşur; deney sonunda katı kalmaz.' : capital(solidLook(rx)) + ' oluşur ve deney sonunda kalır.') :
      'Yeni bir katı oluşmaz' + (rx.solidEnd ? '. Başlangıçtaki katı deney sonunda da görülür.' : rx.solidStart ? '; başlangıçtaki katı çözünür.' : '.');
    var air = !out.gas && record.answers.gas === 'yes';
    var list = [
      { key:'gas', value:out.gas ? 'yes' : 'no', text:out.gas ? 'Kabarcık çıkar.' + (rx.gasNote ? ' Kabarcıklar geç ve seyrek görünebilir; kısa sürede kabarcık görmemek gaz oluşmadığı anlamına gelmez.' : '') : air ? 'Yeni gazdan kaynaklanan kabarcık görülmez. Dökerken karışan hava da kabarcık yapabilir; bu gözlem tek başına yeni gaz kanıtı değildir.' : 'Kabarcık görülmez.' },
      { key:'precipitate', value:out.precipitate ? 'yes' : 'no', text:solidText, look:solidLook(rx), end:rx.solidEnd ? 'yes' : 'no' },
      { key:'color', value:out.color ? 'yes' : 'no', text:colorText },
      { key:'temp', value:rx.tempConcentrated ? 'model' : tempKey, text:rx.tempConcentrated ? 'ΔT ≈ ' + signed + ' · derişik koşulda model kesin bir ısınma ya da soğuma hükmü vermez: ısı kapasitesi suya yakın kabul edildi, seyrelme ısısı ihmal edildi.' :
        'ΔT ≈ ' + signed + ' · ' + (tempKey === 'up' ? 'belirgin artış (≥ ' : tempKey === 'down' ? 'belirgin azalma (≥ ' : 'sıcaklık farkı modelin belirgin değişim eşiğinin altında (< ') + number(T.noticeable) + ' °C).' +
        (rx.tempSlow && Math.abs(rx.tempEnd - rx.tempFinal) >= 0.1 ? ' Yavaş süreç: termometrenin ulaştığı en uç değer ≈ ' + number(rx.tempFinal) + ' °C, gözlem sonundaki ölçüm ≈ ' + number(rx.tempEnd) + ' °C.' : '') }
    ];
    return list.map(function(row) {
      var mine = row.key === 'temp' ? tempOf(record.answers) : record.answers[row.key];
      row.relation = row.value === 'model' ? 'model' : mine === 'unsure' || !mine ? 'unsure' : mine === row.value ? 'same' : row.key === 'gas' && air ? 'air' : 'different';
      // The end state is compared too: only a definite, different answer counts as a difference.
      if (row.end && row.relation === 'same' && record.answers.solidEnd && record.answers.solidEnd !== row.end) { row.relation = record.answers.solidEnd === 'unsure' ? 'unsure' : 'different'; row.endOnly = true; }
      return row;
    });
  }
  var KEY_NAMES = { gas:'Kabarcık', precipitate:'Yeni katı', color:'Renk', temp:'Sıcaklık' };
  var KEY_VALUES = { yes:{ glyph:'✓', label:'Var' }, no:{ glyph:'✕', label:'Yok' }, up:{ glyph:'↑', label:'Arttı' }, down:{ glyph:'↓', label:'Azaldı' }, flat:{ glyph:'≈', label:'Eşiğin altında' }, model:{ glyph:'?', label:'Kesin hüküm yok' } };
  // Teacher review (feedback for learning, not a score): for a sign where the student's observation and the
  // model's expected sign differ, one guiding sentence in the teacher's pattern — what was predicted, what was
  // recorded, what to look at again — then the options to watch again and to correct with a reason.
  var FB_PRED = { gas:'kabarcık', precipitate:'çökelti', color:'renk değişimi' };
  var FB_OBS = { gas:'kabarcık', precipitate:'yeni katı', color:'renk değişimi' };
  function feedbackSentence(state, record, row) {
    var key = row.key, pred = ((record.prediction.answers || {})[key] || {}).choice, mine = key === 'temp' ? tempOf(record.answers) : record.answers[key];
    var D = window.MebiData, solidStart = [state.selectedSlot1, state.selectedSlot2].some(function(id) { var r = D.getReagent(id); return r && r.solid; });
    var look = { gas:'karışımın içinde yükselen kabarcıklara bak', precipitate:solidStart ? 'başlangıçtaki katı ile sonradan oluşan katıyı ayırt et' : 'karışımda bulanıklık ya da dibe çöken yeni bir katı olup olmadığına bak',
      color:'karışımın rengini başlangıçtaki çözeltilerin rengiyle karşılaştır', temp:'ilk ve son termometre okumanı yeniden karşılaştır' }[key];
    var p, m;
    if (key === 'precipitate' && row.endOnly) return 'Karıştırma sırasındaki gözlemin bilimsel gözlemle aynı. Deney sonunu yeniden izle; beherin dibinde ya da çözeltide katı kalıp kalmadığına bak.';
    if (key === 'precipitate' && state.activeReaction.solidTransient && record.answers.solidEnd === 'no') return 'Deney sonunda katı görmemen bilimsel gözlemle aynı. Katı yalnızca karıştırma sırasında, kısa süre görünür. Deneyi yeniden izle; ara görünümde bulanıklık olup olmadığına bak.';
    if (key === 'temp') {
      var P = window.MebiPrediction, po = (P.tempOptions || []).find(function(x) { return x.value === pred; }), mo = tempChoices.find(function(x) { return x.value === mine; });
      p = pred === 'unsure' || !po ? 'Tahmininde sıcaklık konusunda kararsızdın.' : 'Tahmininde sıcaklık için “' + (po.short || po.label) + '” dedin.';
      m = 'Gözleminde “' + (mo ? mo.short || mo.label : 'yanıt yok') + '” kaydettin.';
    } else {
      p = pred === 'yes' ? 'Tahmininde ' + FB_PRED[key] + ' bekledin.' : pred === 'no' ? 'Tahmininde ' + FB_PRED[key] + ' beklemedin.' : 'Tahmininde ' + FB_PRED[key] + ' konusunda kararsızdın.';
      m = mine === 'yes' ? 'Gözleminde ' + FB_OBS[key] + ' belirttin.' : 'Gözleminde ' + FB_OBS[key] + ' belirtmedin.';
    }
    return p + ' ' + m + ' Deneyi yeniden incele; ' + look + '. Açıklamanı gözleminle ilişkilendir.';
  }
  function learningFeedbackHTML(state, record, rows) {
    var diff = rows.filter(function(row) { return row.relation === 'different'; });
    if (!diff.length) return '';
    return '<div class="key-feedback" role="note"><p class="key-feedback-title">Dönüt</p>' + diff.map(function(row) {
      return '<p><b>' + esc(KEY_NAMES[row.key]) + ':</b> ' + esc(feedbackSentence(state, record, row)) + '</p>';
    }).join('') +
      '<div class="key-feedback-actions"><button type="button" class="mebi-btn mebi-btn-secondary mebi-btn-sm" data-action="replayFromObservation">' + window.MebiSVG.icon('reset') + ' Deneyi tekrar izle</button>' +
      '<button type="button" class="mebi-btn mebi-btn-secondary mebi-btn-sm" data-action="setObservationTab" data-arg="observe">Gözlemimi gerekçeyle düzelt</button></div>' +
      '<small>İlk gözlem kaydın korunur. Düzeltmek zorunda değilsin; ilerlemeni engellemez.</small></div>';
  }
  function scienceKeyHTML(state, record, reviewOnly) {
    var rows = scienceKeyRows(state, record), o = get(state), open = o.reasonsOpen;
    // The first time the reasons show, the first row that differs (or was unsure) opens as the example.
    if (open && o.whyOpen === undefined) {
      var first = rows.filter(function(row) { return row.relation !== 'same' && reasonText(state, row.key); })[0];
      o.whyOpen = first ? first.key : '';
      if (first) { o.whyShown = o.whyShown || {}; o.whyShown[first.key] = true; }
    }
    var lead = open ? (o.whyOpen && rows.some(function(row) { return row.key === o.whyOpen && row.relation !== 'same' && row.relation !== 'air'; }) ? 'Gözleminden farklı bir satırın nedeni açık. ' : '') + 'Bir satırın nedenini görmek için “Neden?” düğmesine dokun; bir seferde bir neden açılır.' : 'Bu deneyde dikkatli bir gözlemci şunları görür:';
    return '<section class="key-panel' + (open ? ' has-reasons' : '') + '" aria-labelledby="scienceKeyTitle"><h3 id="scienceKeyTitle" tabindex="-1">Bilimsel gözlem</h3><p class="key-lead">' + lead + '</p><ul>' + rows.map(function(row) {
      var v = KEY_VALUES[row.value], name = KEY_NAMES[row.key];
      var tag = row.relation === 'different' ? '<span class="key-diff">Gözleminden farklı</span>' : row.relation === 'unsure' ? '<span class="key-unsure">Gözleminde emin değildin</span>' : row.relation === 'air' ? '<span class="key-unsure">Hava kabarcığı olabilir</span>' : '';
      // An open reason spans the whole row (under the sign's name too); the button and the lock stay
      // in the value column.
      var why = whyParts(state, row);
      return '<li data-key="' + row.key + '" data-relation="' + row.relation + '"' + (why.box ? ' class="is-why-open"' : '') + '><b>' + esc(name) + '</b><span><span class="key-value"><i data-v="' + row.value + '" aria-hidden="true">' + v.glyph + '</i>' + v.label + '</span>' + tag + '<span class="key-note">' + esc(row.text) + '</span>' + why.btn + '</span>' + why.box + '</li>';
    }).join('') + '</ul>' + (reviewOnly ? '' : learningFeedbackHTML(state, record, rows)) + thresholdHTML() + '</section>';
  }
  var LOCK = '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
  function keyCtaHTML() {
    return '<div class="key-cta"><span class="key-lock">' + LOCK + '</span><p><b>Gözlemin kaydedildi</b>Şimdi kendi gözlemini bilimsel gözlemle karşılaştır. Bu bölüm, gözlemini etkilemesin diye kaydettikten sonra açılır.</p>' +
      '<button type="button" class="key-open" data-action="openScienceKey">Bilimsel gözlemle karşılaştır →</button></div>';
  }
  function number(value) { return Number(value).toLocaleString('tr-TR', { minimumFractionDigits:1, maximumFractionDigits:1 }); }
  // Job 4: the student's two thermometer readings (read at the bench) and the ΔT computed from them.
  function studentReadings(state) {
    var E = window.MebiExperiment, r = E && E.reading ? E.reading(state) : null;
    return r && r.initial && r.final ? { initial:r.initial.value, final:r.final.value, tries:{ initial:r.initial.tries, final:r.final.tries } } : null;
  }
  function signedNumber(value) { var v = Math.round(value * 10) / 10; return (v > 0 ? '+' : v < 0 ? '−' : '') + number(Math.abs(v)); }
  function readingsHTML(state) {
    var o = get(state), E = window.MebiExperiment, r = o.record && o.record.temperature.read ? { initial:{ value:o.record.temperature.read.initial }, final:{ value:o.record.temperature.read.final } } : E.reading(state);
    var T = window.MebiData.temperature || { uncertainty:0.5, noticeable:1 };
    var cell = function(label, v) {
      return '<div class="obs-read-cell"><span class="obs-read-label">' + label + '</span>' + (v ? '<strong class="obs-read-value is-done">' + number(v.value) + ' °C <span aria-hidden="true">✓</span></strong>' : '<strong class="obs-read-value is-missing">Masada okunmadı</strong>') + '</div>';
    };
    var both = r.initial && r.final;
    return '<div class="observation-temperature obs-readings" role="group" aria-label="Termometre okumaların">' +
      cell('İlk (aktarmadan önce)', r.initial) + cell(state.activeReaction && state.activeReaction.tempSlow ? 'Son (en uç değer)' : 'Son', r.final) + windowCellHTML(state) +
      '<div class="obs-read-cell"><span class="obs-read-label">ΔT</span><strong class="obs-read-value is-delta">' + (both ? signedNumber(r.final.value - r.initial.value) + ' °C' : '—') + '</strong></div>' +
      '<p class="obs-read-model">Yaklaşık model verisi · termometre ±' + number(T.uncertainty) + ' °C</p>' +
      (both ? '' : '<p class="obs-read-missing">Son sıcaklığı masadaki termometreden oku. <button type="button" class="obs-read-go" data-action="showObservationDesk">Masaya dön ve oku</button></p>') +
      '</div>';
  }
  // Teacher review: the time window the observation belongs to (representative time on scaled pairs).
  function windowCellHTML(state) {
    var St = window.MebiStoichiometry, p = St && St.profile ? St.profile(state.selectedSlot1, state.selectedSlot2, state.activeReaction && state.activeReaction.condition) : null;
    var scale = p && p.kinetics ? p.kinetics.timeScale : 1;
    if (!(scale > 1)) return '';
    var pose = window.LabScene && window.LabScene.getTransferPose ? window.LabScene.getTransferPose() : null, snap = pose && pose.effects && pose.effects.snapshot;
    var screen = snap && snap.time ? snap.time : 90, real = screen * scale;
    return '<div class="obs-read-cell"><span class="obs-read-label">Gözlem aralığı</span><strong class="obs-read-value">0 – ' + seconds(real) + '</strong><small class="obs-read-note">temsili · ×' + scale + ' hızlı</small></div>';
  }
  // The notes under the readings, as one row of chips (design review): each chip's label is a short
  // summary, its full sentence (word for word) opens on click. The evidence rule stays highlighted.
  function noteChipsHTML(state) {
    var o = get(state), E = window.MebiExperiment, r = o.record && o.record.temperature.read ? o.record.temperature.read : E.reading(state);
    var T = window.MebiData.temperature || { uncertainty:0.5, noticeable:1 }, items = [];
    if (r.initial != null && r.final != null) items.push({ icon:'±', label:'Ölçüm: ±' + number(T.uncertainty) + ' °C',
      body:'Kendi okumalarından hesaplandı · termometre ±' + number(T.uncertainty) + ' °C · |ΔT| &lt; ' + number(T.noticeable) + ' °C ise fark modelin belirgin değişim eşiğinin altında sayılır; sıfır kabul edilmez' });
    items.push({ icon:'!', cls:'is-key', label:'Belirti tek başına kanıt değil', body:'Katının çözünmesi, rengin seyrelmesi ve sıcaklık değişimi tek başına kimyasal değişimi kanıtlamaz. Belirti görülmemesi de tepkimenin hiç olmadığını kanıtlamaz.' });
    timeNotes(state).forEach(function(n) { items.push(n); });
    return '<div class="observation-note-chips" role="group" aria-label="Model notları"><span class="observation-note-chips-head">Model notları</span>' + items.map(function(it) {
      return '<details class="observation-note-chip' + (it.cls ? ' ' + it.cls : '') + '"><summary><b aria-hidden="true">' + it.icon + '</b>' + it.label + '</summary><div class="observation-note-chip-body" role="note">' + it.body + '</div></details>';
    }).join('') + '</div>';
  }
  function temperatureHTML(state) {
    var o = get(state), t = o.record ? o.record.temperature : {
      initial:state.activeReaction.tempInit, final:state.currentTemp, estimated:state.activeReaction.temperatureEstimated
    };
    var finalLabel = t.estimated ? 'Son (tahmini)' : 'Son';
    return '<div class="observation-temperature" aria-label="Sanal deney sıcaklık verileri"><span>İlk: <strong>' + number(t.initial) + ' °C</strong></span><span>' + finalLabel + ': <strong>' + number(t.final) + ' °C</strong></span><span>ΔT: <strong>' + number(t.final - t.initial) + ' °C</strong></span>' + thresholdHTML() + '</div>';
  }
  // Slow pairs run accelerated (teacher review): say by how much, that times are representative,
  // and, where the gas first dissolves, why few bubbles show early on.
  function seconds(value) {
    if (value < 60) return Math.round(value) + ' s';
    var min = value / 60;
    return (min === Math.round(min) ? String(min) : min.toLocaleString('tr-TR', { maximumFractionDigits:1 })) + ' dk';
  }
  // The model notes of one experiment: { head, label (chip summary), icon, cls, body (full sentence) }.
  function timeNotes(state) {
    var rx = state.activeReaction || {}, St = window.MebiStoichiometry;
    var p = St && St.profile ? St.profile(state.selectedSlot1, state.selectedSlot2, rx.condition) : null;
    var scale = p && p.kinetics ? p.kinetics.timeScale : 1, rows = [];
    var half = p && p.kinetics && p.kinetics.halfLife ? ' Yarılanma süresi ≈ ' + seconds(p.kinetics.halfLife) + ' alınmıştır; bu temsili bir model değeridir, ölçülmüş bir süre değildir.' : '';
    if (scale > 1) rows.push({ head:'Zaman', icon:'⏱', label:'Zaman ×' + scale + ' hızlı', body:'Gösterim hızlandırılmıştır (×' + scale + '): ekranda izlenen 10 s ≈ gerçekte ' + seconds(10 * scale) + '. Süreler ve tanecik hareketleri temsili değerlerdir.' + half });
    if (rx.gasNote) rows.push({ head:'Gaz', icon:'○', label:'Kabarcık ≠ gaz', body:esc(rx.gasNote) });
    // Teacher review: a transient colour belongs to a time window, not to the end state.
    if (rx.colorTransient) rows.push({ head:'Renk', icon:'◐', cls:'is-transient', label:'Renk geçici', body:'Soluk sarımsı renk tepkimenin ortasında belirir, tepkime bitince solar. Renk gözlemin, rengi gördüğün zaman aralığına aittir; son durumda renk görmemek normaldir.' });
    // A coloured solution mixed with another solution only gets paler: dilution, not a new substance.
    var D = window.MebiData, r1 = D.getReagent(state.selectedSlot1), r2 = D.getReagent(state.selectedSlot2);
    if (rx.typeCategory === 'none' && r1 && r2 && !r1.solid && !r2.solid && (r1.id === 'Cu(NO3)2' || r2.id === 'Cu(NO3)2'))
      rows.push({ head:'Renk', icon:'i', cls:'is-dilution', label:'Renk açıldı: seyrelme', body:'Renk biraz açıldı: bu seyrelmedir, yeni madde oluşumu değildir.' });
    // Teacher review (temperature): the model's assumptions, shown with every experiment.
    rows.push({ head:'Sıcaklık', icon:'i', cls:'is-temperature-model', label:'Sıcaklık modeli', body:'Sıcaklıklar yaklaşık model değerleridir. Seyreltik çözeltilerin yoğunluğu ve özgül ısı kapasitesi suya yakın kabul edilmiştir. Kabın ısı kapasitesi ihmal edilmiştir. Derişik çözeltilerde tahminin belirsizliği daha büyüktür.' });
    return rows;
  }
  function timeNoteHTML(state) {
    var rows = timeNotes(state).map(function(n) { return '<p' + (n.cls ? ' class="' + n.cls + '"' : '') + '><strong>' + n.head + '</strong> · ' + n.body + '</p>'; });
    return rows.length ? '<div class="observation-time-note" role="note">' + rows.join('') + '</div>' : '';
  }
  // Measurement rule shown with the readings, so 22,0 → 22,5 °C is not silently read as "no change".
  function thresholdHTML() {
    var T = window.MebiData.temperature || { uncertainty:0.5, noticeable:1 };
    return '<small class="observation-temperature-rule">Termometre ±' + number(T.uncertainty) + ' °C · |ΔT| < ' + number(T.noticeable) + ' °C ise fark modelin belirgin değişim eşiğinin altındadır</small>' +
      '<small class="observation-temperature-rule is-evidence">Sıcaklık değişimi tek başına kimyasal tepkime kanıtı değildir; çözünme de ısı alıp verebilir.</small>';
  }
  function observationLabel(value) { return value === 'yes' ? 'Gözledim' : value === 'no' ? 'Gözlemedim' : 'Emin Değilim'; }
  // A round sign (same glyphs and colours as the prediction and observation cards); temperature keeps a word under it.
  function compareSignHTML(value, glyph, label, temp) {
    return '<span class="cmp-sign"><span class="cmp-glyph" data-v="' + esc(value) + '" aria-hidden="true">' + glyph + '</span>' + (temp ? '<small>' + esc(label) + '</small>' : '<span class="sr-only">' + esc(label) + '</span>') + '</span>';
  }
  // The first reason stays visible under the row as one quiet quoted line; focus or tap shows all of it.
  function reasonQuoteHTML(reason) {
    var text = String(reason || '').trim();
    if (!text) return '<span class="cmp-reason is-empty">Gerekçe yazılmamış</span>';
    return '<span class="cmp-reason" tabindex="0" title="' + esc(text) + '"><span class="sr-only">İlk gerekçem: </span>' + esc(text) + '</span>';
  }
  function comparisonHTML(state, reviewOnly) {
    var o = get(state), record = o.record, P = window.MebiPrediction;
    // A prediction made with the single temperature question is compared on one temperature row.
    var compared = record.prediction.answers.temp ? predictionRows() : items();
    // Same / different / undecided, never right / wrong: two wrong answers that agree are not a success,
    // so there is no score, and a difference is marked as something to look into, not as an error.
    var statusIcons = {
      match: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9h14M5 15h14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
      different: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9h14M5 15h14M16 4 8 20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
      uncertain: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.2 9a3 3 0 1 1 4.2 2.8c-.9.4-1.4 1.1-1.4 2v.7M12 18h.01" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>'
    };
    var t = record.temperature, delta = t.read ? signedNumber(t.read.final - t.read.initial) : number(t.final - t.initial);
    var body = compared.map(function(item) {
      var temp = item.key === 'temp';
      var prediction = record.prediction.answers[item.key], answer = temp ? tempOf(record.answers) : record.answers[item.key];
      var result = prediction.choice === 'unsure' ? 'İlk tahminimde kararsızdım' : answer === 'unsure' ? 'Gözlemimden emin değilim' : prediction.choice === answer ? 'Tahminimle aynı' : 'Tahminimden farklı';
      var predictionOption = (temp ? P.tempOptions : [{value:'yes',label:'Evet',glyph:'✓'},{value:'no',label:'Hayır',glyph:'✕'},{value:'unsure',label:'Kararsızdım',glyph:'?'}]).find(function(option) { return option.value === prediction.choice; }) || { label:'—', glyph:'–' };
      var predictionLabel = prediction.choice === 'unsure' ? 'Kararsızdım' : temp ? (predictionOption.short || predictionOption.label) : predictionOption.label;
      var observed = (temp ? tempChoices : choices).find(function(choice) { return choice.value === answer; }) || { label:'Yanıt yok', glyph:'–' };
      var observedLabel = temp ? observed.short || observed.label : observationLabel(answer);
      var status = prediction.choice === 'unsure' || answer === 'unsure' ? 'uncertain' : prediction.choice === answer ? 'match' : 'different';
      var statusLabel = status === 'match' ? 'Aynı' : status === 'different' ? 'Farklı' : 'Kararsız';
      var statusIcon = statusIcons[status];
      // A different row points to the reflection field below ("Neden farklı olabilir?").
      var look = status === 'different' && !reviewOnly ? '<label class="cmp-look" for="observationReflection">Neden farklı olabilir? ↓</label>' : '';
      var solid = item.key === 'precipitate' && solidRx(state);
      return '<tr class="observation-comparison-row" data-comparison="' + status + '"><th scope="row"><span class="cmp-name">' + esc(rowLabel(state, item)) + '</span>' + (temp ? '<small class="cmp-delta">ΔT ' + delta + ' °C</small>' : '') + reasonQuoteHTML(prediction.reason) + '</th>' +
        '<td>' + compareSignHTML(prediction.choice, predictionOption.glyph, predictionLabel, temp) + '</td><td>' + compareSignHTML(answer, observed.glyph, observedLabel, temp) + (item.key === 'color' && answer === 'yes' && whereText(record.answers) ? '<small class="cmp-where">' + esc(whereText(record.answers, state)) + '</small>' : '') + (item.key === 'precipitate' && endText(record.answers) ? '<small class="cmp-where">' + endText(record.answers) + '</small>' : '') + '</td>' +
        '<td><span class="comparison-result is-' + status + '" aria-label="' + esc(result) + '" title="' + esc(result) + '">' + statusIcon + '<span>' + statusLabel + '</span></span>' + look + '</td></tr>' +
        (solid && solid.solidNote ? '<tr class="cmp-solid-note-row"><td colspan="4"><p class="cmp-solid-note">' + esc(solid.solidNote) + '</p></td></tr>' : '');
    }).join('');
    return '<div class="observation-compare-layout"><div class="comparison-table-wrap"><p class="cmp-section-label" aria-hidden="true">Benim kaydım</p><div class="comparison-title-row"><h2 class="comparison-section-title">Tahminim ve Gözlemim</h2></div><table class="learning-matrix observation-comparison-table"><caption class="sr-only">İlk tahminin ve kaydettiğin gözlemin karşılaştırması.</caption><thead><tr><th scope="col">Değişim</th><th scope="col">Tahminim</th><th scope="col">Gözlemim</th><th scope="col"><span class="sr-only">Karşılaştırma</span></th></tr></thead><tbody>' + body +
      // Layout A (teacher review): the student's own record on the left (table, note, reflection),
      // the scientific observation alone on the right, locked or open in the same place.
      // DOM order table → key → own notes, so a single column shows the key right under the table.
      '</tbody></table><p class="cmp-match-note">“Aynı”, tahminin ile gözleminin örtüştüğünü gösterir; bilimsel olarak doğru olduğunu göstermez. Bilimsel gözlemle karşılaştır.</p></div>' +
      '<div class="observation-notes comparison-evidence comparison-science">' + (o.keyOpen ? scienceKeyHTML(state, record, reviewOnly) : '<p class="cmp-section-label is-key">Bilimsel gözlem</p>' + temperatureHTML(state) + keyCtaHTML()) + timeNoteHTML(state) + '</div>' +
      '<div class="observation-notes comparison-evidence comparison-own"><div class="observation-saved-note"><strong>Gözlem notum</strong><blockquote>' + esc(record.note) + '</blockquote>' +
      (record.revisions && record.revisions.length ? '<p class="observation-revised">İlk gözlem kaydın korundu · ' + record.revisions.length + ' düzeltme' + (record.reviseReason ? ' · Gerekçem: “' + esc(record.reviseReason) + '”' : '') + '</p>' : '') + '</div>' +
      (reviewOnly ? '' : '<div class="comparison-reflection"><label class="observation-label" for="observationReflection">' + window.MebiSVG.icon('helpCircle') + 'Farklı çıkan belirtiyi incele: Tahminimde ne değişti? <span>(İsteğe bağlı)</span></label><textarea id="observationReflection" class="observation-textarea" rows="3" maxlength="400" data-observation-control="reflection" placeholder="Hangi tahmininle gözlemin farklıydı? Hangi bulguya dayandın?">' + esc(o.reflection) + '</textarea>' +
      '<p class="observation-saved" id="observationReflectionStatus" role="status">' + (o.reflectionSaved ? 'Karşılaştırma notun kaydedildi.' : '') + '</p></div>') + '</div></div>';
  }
  var notePlaceholder = 'Yalnızca gördüğünü yaz (renk, katı, kabarcık, sıcaklık). Nedenini Açıkla adımında yazacaksın.';
  var noteHelp = 'Gördüğün bulguyu kendi cümlenle yaz.';
  // Gentle, non-blocking: formulas, ions or causal phrases belong to the explanation step.
  function interpretationWarning(note) {
    var text = String(note || '');
    if (!text.trim()) return '';
    var formula = /\b(?:[A-Z][a-z]?\d*){2,}\b|[A-Z][a-z]?\d*[+\-⁺⁻](?=\s|$|[.,;)])|[₀-₉⁺⁻]|\biyon/.test(text);
    var interpretation = /çünkü|nedeniyle|yüzünden|bu yüzden|tepkime(?:si)? (?:oldu|gerçekleşti)|oluştu çünkü|kimyasal değişim|fiziksel değişim|tanecik|molekül/i.test(text);
    return formula || interpretation ? 'Bu notta yorum veya formül var gibi görünüyor. Gözlem notunda yalnızca gördüklerini yaz; nedenini Açıkla adımında anlatacaksın.' : '';
  }
  // opt.yan: the work desk's narrow Gözlem alanı (js/asamalar/deney.js) — short column headings, and no
  // readings block (the readings stay in the Ölçüm alanı on the left).
  function formHTML(state, opt) {
    opt = opt || {};
    var o = get(state);
    var errRows = (o.errors && o.errors.rows) || {};
    var errNote = !!(o.errors && o.errors.note);
    return '<div class="observation-form-layout"><div class="observation-signs"><table class="learning-matrix observation-matrix"><caption class="sr-only">Her belirti için gözlemini kaydet. Emin Değilim geçerli bir yanıttır.</caption><colgroup><col class="obs-sign-col"><col class="obs-col-yes"><col class="obs-col-no"><col class="obs-col-unsure"></colgroup><thead><tr><th scope="col">Belirti</th>' + choices.map(function(choice) { return '<th scope="col" class="learning-choice-heading obs-heading-' + choice.value + '">' + (opt.yan ? (SHORT_HEAD[choice.value] || choice.label) : choice.label) + '</th>'; }).join('') + '</tr></thead><tbody>' + rows().map(function(item) {
      var rowError = !!errRows[item.key], P = window.MebiPrediction;
      if (item.key === 'temp') {
        // Same wording as the prediction card's temperature question.
        return '<tr class="observation-row observation-temp-row' + (rowError ? ' has-error' : '') + '"><th scope="row"><div class="prediction-label"><div><strong>' + item.label + '</strong><small>' + esc(item.detail) + '</small></div></div></th>' +
          P.tempChoicesHTML({ key:'temp', rowLabel:item.label, groupLabel:item.label + ': ' + item.detail, current:tempOf(o.answers), action:'setObservationChoice', controlAttr:'data-observation-control', options:tempChoices }) + '</tr>';
      }
      var label = rowLabel(state, item);
      return '<tr class="observation-row' + (rowError ? ' has-error' : '') + '"><th scope="row">' + (ASK[item.key] ? '<div class="prediction-label is-question"><div><strong>' + ASK[item.key][0] + '</strong><small>' + ASK[item.key][1] + '</small></div></div>' : esc(label)) + '</th>' + choices.map(function(choice) {
        return '<td class="sign-cell">' + P.choiceButtonHTML({ value:choice.value, action:'setObservationChoice', arg:item.key + ':' + choice.value, controlAttr:'data-observation-control', control:item.key + '-' + choice.value,
          aria:label + ': ' + choice.label, title:choice.label, glyph:choice.glyph, pressed:o.answers[item.key] === choice.value }) + '</td>';
      }).join('') + '</tr>' + (item.key === 'color' && whereNeeded(o.answers) ? whereRowHTML(o, rowError, state) : '');
    }).join('') + '</tbody></table></div><div class="observation-notes">' + reviseHTML(o) + (opt.yan ? '' : readingsHTML(state)) + noteChipsHTML(state) + '<label class="observation-label" for="observationNote">Gözlem Notum</label><textarea class="observation-textarea' + (errNote ? ' has-error' : '') + '" id="observationNote" data-observation-control="note" rows="4" maxlength="400" placeholder="' + esc(notePlaceholder) + '" aria-describedby="observationNoteHint">' + esc(o.note) + '</textarea>' +
      '<div class="observation-note-meta"><span id="observationNoteHint" class="' + (interpretationWarning(o.note) ? 'is-warning' : '') + '" role="status" aria-live="polite">' + esc(interpretationWarning(o.note) || noteHelp) + '</span><span id="observationNoteCount">' + o.note.length + ' / 400</span></div>' + hintChipsHTML() + '</div></div>';
  }
  var ASK = { gas:['Kabarcık', 'Karıştırma sırasında veya sonrasında kabarcık gözledin mi?'], precipitate:['Yeni katı', 'Karıştırma sırasında yeni katı gözledin mi?'], solidEnd:['Kalan katı', 'Deney sonunda katı kaldı mı?'] };
  var SHORT_HEAD = { yes:'Gözledim', no:'Gözlemedim', unsure:'Emin değilim' };
  // Teacher review: after the scientific observation has been seen, a change to the saved record is a
  // reasoned correction; the first record stays.
  function reviseHTML(o) {
    if (!o.record || !o.keyOpen) return '';
    var err = !!(o.errors && o.errors.reason);
    return '<div class="observation-revise' + (err ? ' has-error' : '') + '"><label class="observation-label" for="observationReviseReason">Düzeltme gerekçem</label>' +
      '<textarea class="observation-textarea" id="observationReviseReason" data-observation-control="revise" rows="2" maxlength="300" placeholder="Deneyde neyi yeniden inceledin? Gözlemini neden düzeltiyorsun?">' + esc(o.reviseReason || '') + '</textarea>' +
      '<small>İlk gözlem kaydın silinmez; öğretmenin ilk kaydını ve düzeltmeni birlikte görür.</small></div>';
  }
  // Opens under "Renk değişimi" once it is "Gözledim": where the colour was seen (more than one allowed).
  function whereRowHTML(o, rowError, state) {
    var list = whereOf(o.answers);
    return '<tr class="observation-row observation-where-row' + (rowError ? ' has-error' : '') + '"><td colspan="4"><div class="observation-where" role="group" aria-labelledby="observationWhereLabel">' +
      '<span class="observation-where-q" id="observationWhereLabel">Renk nerede değişti? <small>Birden fazla seçebilirsin.</small></span><span class="observation-where-chips">' +
      WHERE.map(function(w) {
        var on = list.indexOf(w.value) > -1;
        return '<button type="button" class="observation-where-chip' + (on ? ' is-on' : '') + '" data-where="' + w.value + '" data-action="setObservationChoice" data-arg="colorWhere:' + w.value + '" data-observation-control="colorWhere-' + w.value + '" aria-pressed="' + on + '" title="' + esc(w.title) + '">' +
          (w.value === 'unsure' ? '' : '<span class="observation-where-dot" aria-hidden="true"></span>') + esc(whereLabel(state, w)) + '</button>';
      }).join('') + '</span></div></td></tr>';
  }
  // Observation-language starters: each chip names a sign to describe, never a cause.
  // (No smell chip: students do not smell laboratory chemicals.)
  var noteHints = ['Başlangıçta', 'İşlem sırasında', 'Deney sonunda', 'Kabarcık', 'Sıcaklık'];
  function hintChipsHTML() {
    return '<div class="observation-hints" role="group" aria-label="Gözlem notu başlangıçları">' + noteHints.map(function(hint) {
      return '<button type="button" class="observation-hint" data-observation-hint="' + esc(hint) + ': " title="Notuna “' + esc(hint) + ':” ekle">' + esc(hint) + ': …</button>';
    }).join('') + '</div>';
  }
  // Every stage card (prediction, observation, explanation, model) shows the same compact reagent chips.
  // Teacher review: which experiment this is (number, condition, concentrations, order), the same on every stage.
  function identity(state) {
    var D = window.MebiData, list = state.collection || [], id = state.predictionRecord && state.predictionRecord.id, at = id ? list.findIndex(function(c) { return c && c.experimentId === id; }) : -1;
    var setup = D.experimentSetup(state.selectedSlot1, state.selectedSlot2);
    return { no:'Deney #' + String((at < 0 ? list.length : at) + 1).padStart(3, '0'), condition:setup.conditionLabel, items:setup.items, order:setup.items[1].f + ' → ' + setup.items[0].f };
  }
  function identityHTML(state) {
    var k = identity(state);
    return '<span class="deney-kunye"><b>' + k.no + '</b>' + (k.condition ? ' · ' + esc(k.condition) : '') + ' · <span class="deney-kunye-sira">Aktarım: ' + esc(k.order) + '</span></span>';
  }
  function pairHTML(state) {
    var items = identity(state).items, i = 0;
    return '<div class="deney-ust">' + window.MebiPrediction.reagentPairHTML([state.selectedSlot1, state.selectedSlot2], 'Deneyde karıştırılan maddeler')
      .replace(/<small>[^<]*<\/small>/g, function() { return '<small>' + esc(items[i++].amount) + '</small>'; }) + identityHTML(state) + '</div>';
  }
  function deskHTML(state) {
    var attentionClass = state && state.benchAttention ? ' is-attention-pulse' : '';
    // Job 4: once the change has stopped, the final temperature is read at the thermometer and typed in the
    // Ölçüm alanı (js/experiment.js readingRowHTML) before the observation card opens.
    var E = window.MebiExperiment, needs = !!(E.needsFinalReading && E.needsFinalReading(state) && E.reading(state).initial);
    return '<aside class="bench-dock' + attentionClass + (needs ? ' needs-reading' : '') + '" id="benchDock"><header class="dock-header"><span class="dock-badge">3. Deney · Gözlem</span><h3 class="dock-title">' + (needs ? 'Değişim durdu' : 'Karışımı İncele') + '</h3><p class="dock-subtext">' + (needs ? 'Gözlem kartını açmadan önce son sıcaklığı termometreden oku ve soldaki Ölçüm alanına yaz.' : 'Deney masasında karışımı yeniden inceleyebilirsin. Gözlem ve karşılaştırma işlemleri ana gözlem kartındadır.') + '</p></header>' +
      '<button type="button" class="mebi-btn mebi-btn-primary dock-btn-full" data-action="openObservationCard"' + (needs ? ' disabled' : '') + '>Gözlem kartını aç →</button>' + window.MebiExperiment.actionsHTML() + '</aside>';
  }
  function reviewModalHTML(state) {
    var o = get(state), record = o.record;
    if (!record) return '';
    // Right after the explanation is saved the same dialog opens as "Gözlemlerin nedenleri" (job 3 · A).
    var reasons = !!state.reasonsReview;
    var eyebrow = reasons ? ' 4. Açıkla' : ' 3. Deney', title = reasons ? 'Açıklaman kaydedildi · Gözlemlerin nedenleri' : 'Tahminim ve Gözlemim';
    var intro = reasons ? 'Açıklamanı yazdın. Şimdi gözlemlerinin nedenlerine bak; sonra model aşamasına geç.' : 'İlk tahminin ile kendi gözlem kaydını karşılaştır.';
    var footer = reasons ?
      '<button type="button" class="mebi-btn mebi-btn-secondary mebi-btn-sm" data-action="closePredictionDialog">Açıklamamı Düzenle</button>' +
      '<button type="button" class="mebi-btn mebi-btn-primary mebi-btn-sm" data-action="toModel">Model Aşamasına Geç →</button>' :
      '<button type="button" class="mebi-btn mebi-btn-primary mebi-btn-sm" data-action="closePredictionDialog">Açıklama Aşamasına Devam Et</button>';
    return '<dialog id="explanationPredictionDialog" class="explanation-prediction-dialog mebi-comparison-dialog prediction-card observation-card is-comparing is-modal-view' + (reasons ? ' is-reasons' : '') + '" aria-labelledby="predictionReviewTitle">' +
        '<header class="learning-card-header">' +
          '<button type="button" class="modal-close-btn-topright" data-action="closePredictionDialog" aria-label="Kapat" title="Kapat"><svg class="ikn" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg></button>' +
          '<div class="learning-header-copy">' +
            '<div class="prediction-heading arena-stage-heading">' +
              '<span class="prediction-eyebrow">' + window.MebiSVG.icon('beakerIc') + eyebrow + '</span>' +
              '<h1 id="predictionReviewTitle">' + title + '</h1>' +
            '</div>' +
            '<p class="prediction-intro">' + intro + '</p>' +
          '</div>' +
          pairHTML(state) +
        '</header>' +
        '<div id="observationPanelModal" class="prediction-content">' +
          comparisonHTML(state, true) +
        '</div>' +
        '<footer class="prediction-footer observation-footer">' +
          '<div class="prediction-actions">' + footer + '</div>' +
        '</footer>' +
    '</dialog>';
  }

  function render(state) {
    var o = get(state), comparing = o.tab === 'compare' && o.record;
    var message = o.storageError ? 'Bu oturumda kaydedildi; tarayıcıda kalıcı kayıt yapılamadı.' : o.message || 'Emin Değilim geçerli bir yanıttır.';
    var leftActions = '<div class="prediction-footer-left"><button type="button" class="mebi-btn mebi-btn-secondary mebi-btn-sm" data-action="restartExperiment">Deneyi Yeniden Başlat</button></div>';
    var rightActions = comparing ?
      '<div class="prediction-actions"><button type="button" class="mebi-btn mebi-btn-secondary mebi-btn-sm" data-action="setObservationTab" data-arg="observe" data-observation-control="back-observe">' + (o.keyOpen ? 'Gözlemimi Düzelt' : 'Gözlem Kartına Dön') + '</button>' +
      '<button type="button" class="mebi-btn mebi-btn-primary mebi-btn-sm" data-action="toCard">Açıklama Aşamasına Devam Et</button></div>' :
      '<div class="prediction-actions"><span id="observationSavedStatus" class="prediction-saved-status" role="status" aria-live="polite"></span><button type="button" id="saveAndProceedButton" class="mebi-btn mebi-btn-primary mebi-btn-sm" data-action="saveObservationAndProceed">' + window.MebiSVG.icon('save') + ' Gözlemi Kaydet ve Karşılaştır →</button></div>';
    var centerInfo = !comparing && o.storageError ?
      '<div><p class="is-storage-error">Bu oturumda kaydedildi; tarayıcıda kalıcı kayıt yapılamadı.</p></div>' : '';

    return '<section class="prediction-card observation-card' + (comparing ? ' is-comparing' : '') + (o.record ? ' is-recorded' : '') + '" id="observationCard" aria-labelledby="observationTitle"><header class="learning-card-header"><div class="learning-header-copy"><div class="prediction-heading arena-stage-heading"><span class="prediction-eyebrow">' + window.MebiSVG.icon('beakerIc') + ' 3. Deney</span><h1 id="observationTitle">' + (comparing ? 'Tahminim ve Gözlemim' : 'Gözlemini Kaydet') + '</h1></div><p class="prediction-intro">' + (comparing ? 'İlk tahminin ile kendi gözlem kaydını karşılaştır.' : 'Gözlemlerini kaydet. Başlangıç ve son sıcaklık değerlerini karşılaştır.') + '</p></div>' + pairHTML(state) + '</header>' +
      '<div id="observationPanel" class="prediction-content" role="region" aria-labelledby="observationTitle">' + (comparing ? comparisonHTML(state) : formHTML(state)) + '</div>' +
      '<p class="observation-message" id="observationMessage" role="alert">' + (comparing ? '' : esc(o.message)) + '</p>' +
      '<footer class="prediction-footer observation-footer">' + leftActions + centerInfo + rightActions + '</footer></section>';
  }
  function wireInputs(state) {
    var note = document.getElementById('observationNote'), reflection = document.getElementById('observationReflection');
    function noteChanged() {
      if (setNote(state, note.value)) {
        note.classList.remove('has-error');
        var cnt = document.getElementById('observationNoteCount');
        if (cnt) cnt.textContent = get(state).note.length + ' / 400';
        var hint = document.getElementById('observationNoteHint'), warning = interpretationWarning(get(state).note);
        if (hint) { hint.textContent = warning || noteHelp; hint.classList.toggle('is-warning', !!warning); }
        var msg = document.getElementById('observationMessage');
        if (msg) msg.textContent = '';
      }
    }
    if (note) note.addEventListener('input', noteChanged);
    // Model note chips: one open at a time.
    var chips = document.querySelectorAll('.observation-note-chip');
    chips.forEach(function(chip) {
      chip.addEventListener('toggle', function() { if (chip.open) chips.forEach(function(other) { if (other !== chip) other.open = false; }); });
    });
    // A tap anywhere outside an open chip (or Esc) closes it. Bound once: chips are re-rendered.
    if (!window.__mebiNoteChipClose) {
      window.__mebiNoteChipClose = true;
      document.addEventListener('pointerdown', function(ev) {
        document.querySelectorAll('.observation-note-chip[open]').forEach(function(open) { if (!open.contains(ev.target)) open.open = false; });
      }, true);
      document.addEventListener('keydown', function(ev) {
        if (ev.key !== 'Escape') return;
        document.querySelectorAll('.observation-note-chip[open]').forEach(function(open) { open.open = false; var s = open.querySelector('summary'); if (s && open.contains(document.activeElement)) s.focus(); });
      });
    }
    // Hint chips append a starter ("Renk: ") and leave the cursor after it, without re-rendering the card.
    if (note) document.querySelectorAll('[data-observation-hint]').forEach(function(chip) {
      chip.addEventListener('click', function() {
        var add = (note.value && !/\s$/.test(note.value) ? ' ' : '') + chip.dataset.observationHint;
        if (note.value.length + add.length > 400) return;
        note.value += add; note.focus(); note.setSelectionRange(note.value.length, note.value.length);
        noteChanged();
      });
    });
    var revise = document.getElementById('observationReviseReason');
    if (revise) revise.addEventListener('input', function() {
      if (setReviseReason(state, revise.value)) { revise.parentNode.classList.remove('has-error'); var msg = document.getElementById('observationMessage'); if (msg) msg.textContent = ''; }
    });
    if (reflection) reflection.addEventListener('input', function() {
      if (setReflection(state, reflection.value)) {
        var st = document.getElementById('observationReflectionStatus');
        if (st) st.textContent = '';
        var msg = document.getElementById('observationMessage');
        if (msg) msg.textContent = '';
      }
    });
  }

  window.MebiObservation = { pairHTML:pairHTML, identity:identity, identityHTML:identityHTML, answerSummary:answerSummary, reset:reset, get:get, editable:editable, complete:complete, setChoice:setChoice, setNote:setNote, save:save,
    setTab:setTab, openKey:openKey, openReasons:openReasons, showReason:showReason, reasonBox:reasonBox, openReasonKey:openReasonKey, reasonsOpen:function(state) { return !!(state.observation && get(state).reasonsOpen); }, scienceKeyRows:scienceKeyRows, showLab:showLab, setReviseReason:setReviseReason, setReflection:setReflection, saveReflection:saveReflection, render:render, deskHTML:deskHTML, formHTML:formHTML, comparisonHTML:comparisonHTML, rows:rows, reviewModalHTML:reviewModalHTML, reviewBodyHTML:function(state) { return comparisonHTML(state, true); }, wireInputs:wireInputs };
})(window);
