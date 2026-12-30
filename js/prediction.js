/* Reasoned predictions: draft decisions, local records and post-experiment evidence. */
(function(window) {
  'use strict';
  var STORAGE_KEY = 'tepkime_arenasi_predictions_v1';
  // A temperature change counts only when it reaches the noticeable threshold (data.js TEMPERATURE).
  var NOTICEABLE = (window.MebiData && window.MebiData.temperature && window.MebiData.temperature.noticeable) || 1;
  var NOTICEABLE_TEXT = NOTICEABLE.toFixed(1).replace('.', ',') + ' °C';
  var items = [
    { key:'gas', label:'Kabarcık', detail:'Karıştırma sırasında veya sonrasında kabarcık gözlemlemeyi bekliyor musun?', icon:'gas', prompt:'Bu maddelerle ilgili hangi bilgin kararını destekliyor?' },
    { key:'precipitate', label:'Yeni katı oluşumu', detail:'Karıştırma sırasında yeni bir katı bekliyor musun?', icon:'precipitate', prompt:'Yeni bir katı bekliyor musun? Neden?' },
    { key:'color', label:'Renk değişimi', detail:'Başlangıca göre değişim', icon:'color', prompt:'Başlangıç renklerini ve karışımı nasıl düşünüyorsun?' },
    { key:'tempRise', label:'Sıcaklık artışı', detail:'Son sıcaklık en az ' + NOTICEABLE_TEXT + ' yüksek', icon:'temp', prompt:'Sıcaklığın artacağını neden düşünüyor veya düşünmüyorsun?' },
    { key:'tempFall', label:'Sıcaklık düşmesi', detail:'Son sıcaklık en az ' + NOTICEABLE_TEXT + ' düşük', icon:'temp', prompt:'Sıcaklığın düşeceğini neden düşünüyor veya düşünmüyorsun?' }
  ];
  var options = [{value:'yes',label:'Evet',glyph:'✓'},{value:'no',label:'Hayır',glyph:'✕'},{value:'unsure',label:'Kararsızım',glyph:'?'}];
  // The prediction asks temperature once (teacher review: one question, less cognitive load):
  // "Son sıcaklık ilk sıcaklığa göre?" Artar / Azalır / Belirgin değişmez / Kararsızım.
  // `items` stays the five observable signs; a saved record also carries tempRise / tempFall
  // derived from this one answer. The observation card asks the same single question.
  var SAVED_TEXT = 'Tahminin kaydedildi. Deneyden sonra kendi gözleminle karşılaştıracaksın.';
  var tempOptions = [{value:'up',label:'Artar',short:'Artar',glyph:'↑'},{value:'down',label:'Azalır',short:'Azalır',glyph:'↓'},{value:'flat',label:'Belirgin değişmez',short:'Belirgin değişmez',glyph:'≈'},{value:'unsure',label:'Kararsızım',short:'Kararsız',glyph:'?'}];
  var tempQuestion = { key:'temp', label:'Sıcaklık değişimi', detail:'Son sıcaklık ilk sıcaklığa göre?', icon:'temp', prompt:'Sıcaklığın nasıl değişeceğini neden böyle düşünüyorsun?' };
  // Round choice button shared by the prediction and observation cards (C style).
  function choiceButtonHTML(o) {
    return '<button type="button" class="sign-choice" data-v="' + o.value + '" data-action="' + o.action + '" data-arg="' + o.arg + '" ' + o.controlAttr + '="' + o.control + '" aria-label="' + esc(o.aria) + '" title="' + esc(o.title) + '" aria-pressed="' + !!o.pressed + '"><span class="sign-glyph" aria-hidden="true">' + o.glyph + '</span></button>';
  }
  // Four temperature choices with a caption under each, spanning the three choice columns.
  function tempChoicesHTML(o) {
    return '<td class="sign-cell sign-temp-cell" colspan="3"><div class="sign-temp" role="group" aria-label="' + esc(o.groupLabel) + '">' + o.options.map(function(option) {
      return '<span class="sign-slot' + (o.current === option.value ? ' is-on' : '') + '">' + choiceButtonHTML({ value:option.value, action:o.action, arg:o.key + ':' + option.value, controlAttr:o.controlAttr, control:o.key + '-' + option.value,
        aria:o.rowLabel + ': ' + option.label, title:option.title || option.label, glyph:option.glyph, pressed:o.current === option.value }) + '<small aria-hidden="true">' + option.short + '</small></span>';
    }).join('') + '</div></td>';
  }
  var questions = items.slice(0, 3).concat([tempQuestion]);
  var CHOICE = /^(yes|no|unsure)$/, TEMP_CHOICE = /^(up|down|flat|unsure)$/;
  function validChoice(key, choice) { return (key === 'temp' ? TEMP_CHOICE : CHOICE).test(choice); }
  function tempLabel(value) { var o = tempOptions.find(function(option) { return option.value === value; }); return o ? o.label : 'Yanıt yok'; }
  function derive(temp) {
    var map = { up:['yes','no'], down:['no','yes'], flat:['no','no'], unsure:['unsure','unsure'] }[temp.choice];
    return { tempRise:{ choice:map[0], reason:temp.reason }, tempFall:{ choice:map[1], reason:temp.reason } };
  }
  function esc(value) { return String(value == null ? '' : value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  function copy(value) { return JSON.parse(JSON.stringify(value)); }
  function label(value) { return value === 'yes' ? 'Evet' : value === 'no' ? 'Hayır' : value === 'unsure' ? 'Kararsızım' : 'Yanıt yok'; }
  function empty() {
    var answers = {};
    questions.forEach(function(item) { answers[item.key] = { choice:null, reason:'' }; });
    return answers;
  }
  function reset(state) {
    state.predictionAnswers = empty();
    state.predictionRecord = null;
    state.predictionNonePrevious = null;
    state.predictionMessage = '';
    state.predictionStorageError = false;
    state.prediction = [];
  }
  function validRecord(record) {
    return record && record.version === 1 && typeof record.id === 'string' && Array.isArray(record.pair) && record.pair.length === 2 &&
      record.pair.every(function(id) { return !!window.MebiData.getReagent(id); }) &&
      typeof record.createdAt === 'string' && isFinite(Date.parse(record.createdAt)) &&
      (!record.startedAt || (typeof record.startedAt === 'string' && isFinite(Date.parse(record.startedAt)))) &&
      record.answers && items.every(function(item) {
        var answer = record.answers[item.key];
        return answer && /^(yes|no|unsure)$/.test(answer.choice) && typeof answer.reason === 'string' && answer.reason.trim() && answer.reason.length <= 240;
      });
  }
  function readRecords() {
    var records = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '[]');
    if (!Array.isArray(records)) throw new Error('Invalid prediction records');
    return records.filter(validRecord);
  }
  function writeRecord(state, record) {
    try {
      var records = readRecords();
      var existing = records.findIndex(function(value) { return value.id === record.id; });
      // An experiment's original prediction is never replaced by a later draft.
      if (existing !== -1 && records[existing].startedAt) return;
      if (existing === -1) records.push(copy(record)); else records[existing] = copy(record);
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
      state.predictionStorageError = false;
    } catch (error) { state.predictionStorageError = true; }
  }
  function started(state) {
    if (state.predictionRecord && state.predictionRecord.startedAt) return true;
    try {
      return !!(state.predictionRecord && readRecords().some(function(record) { return record.id === state.predictionRecord.id && record.startedAt; }));
    } catch (error) { return false; }
  }
  function editable(state) { return state.screen === 'lab' && (state.labStep === 'predict' || state.labStep === 'predictionSaved') && !started(state); }
  function invalidateSave(state) { state.labStep = 'predict'; state.predictionMessage = ''; }
  function complete(state) {
    return questions.filter(function(item) {
      var answer = state.predictionAnswers && state.predictionAnswers[item.key];
      return answer && validChoice(item.key, answer.choice) && answer.reason.trim();
    }).length;
  }
  // "Hiçbiri": no gas, no new solid, no colour change and no noticeable temperature change.
  function noneChoice(item) { return item.key === 'temp' ? 'flat' : 'no'; }
  function allNo(state) { return questions.every(function(item) { return state.predictionAnswers[item.key] && state.predictionAnswers[item.key].choice === noneChoice(item); }); }
  function setChoice(state, value) {
    if (!editable(state)) return false;
    var parts = String(value).split(':');
    if (!questions.some(function(item) { return item.key === parts[0]; }) || !validChoice(parts[0], parts[1])) return false;
    if (state.predictionAnswers[parts[0]].choice !== parts[1]) invalidateSave(state);
    state.predictionAnswers[parts[0]].choice = parts[1];
    return true;
  }
  function setReason(state, key, value) {
    if (!editable(state) || !questions.some(function(item) { return item.key === key; })) return false;
    value = String(value).slice(0,240);
    if (state.predictionAnswers[key].reason !== value) invalidateSave(state);
    state.predictionAnswers[key].reason = value;
    return true;
  }
  function toggleNone(state) {
    if (!editable(state)) return false;
    invalidateSave(state);
    if (allNo(state)) {
      questions.forEach(function(item) { state.predictionAnswers[item.key].choice = state.predictionNonePrevious ? state.predictionNonePrevious[item.key] : null; });
      state.predictionNonePrevious = null;
    } else {
      state.predictionNonePrevious = {};
      questions.forEach(function(item) {
        state.predictionNonePrevious[item.key] = state.predictionAnswers[item.key].choice;
        state.predictionAnswers[item.key].choice = noneChoice(item);
      });
    }
    state.predictionMessage = '';
    return true;
  }
  function legacyChoices(answers) {
    var selected = [];
    items.forEach(function(item) { if (answers[item.key].choice === 'yes') { var key = /^temp/.test(item.key) ? 'temp' : item.key; if (selected.indexOf(key) === -1) selected.push(key); } });
    if (items.every(function(item) { return answers[item.key].choice === 'no'; })) selected.push('none');
    return selected;
  }
  // Older drafts (two temperature rows) or restored snapshots get the current question set.
  function ensure(state) {
    var answers = state.predictionAnswers || (state.predictionAnswers = empty());
    questions.forEach(function(item) { if (!answers[item.key]) answers[item.key] = { choice:null, reason:'' }; });
    return answers;
  }
  function save(state) {
    if (!editable(state) || !state.activeReaction) return false;
    ensure(state);
    if (complete(state) !== questions.length) { state.predictionMessage = 'Her belirti için bir karar seç ve kısa gerekçeni yaz. Kararsızım geçerli bir yanıttır.'; return false; }
    var answers = {};
    questions.forEach(function(item) { answers[item.key] = { choice:state.predictionAnswers[item.key].choice, reason:state.predictionAnswers[item.key].reason.trim() }; });
    var derived = derive(answers.temp);
    answers.tempRise = derived.tempRise; answers.tempFall = derived.tempFall;
    var now = new Date().toISOString();
    state.predictionRecord = { version:1, id:state.predictionRecord ? state.predictionRecord.id : (window.crypto && window.crypto.randomUUID ? window.crypto.randomUUID() : Date.now() + '-' + Math.random().toString(36).slice(2)),
      pair:[state.selectedSlot1,state.selectedSlot2], setup:window.MebiData.experimentSetup ? window.MebiData.experimentSetup(state.selectedSlot1, state.selectedSlot2) : null, answers:answers, createdAt:state.predictionRecord ? state.predictionRecord.createdAt : now, updatedAt:now, startedAt:null };
    state.prediction = legacyChoices(answers);
    writeRecord(state, state.predictionRecord);
    state.labStep = 'predictionSaved';
    state.predictionMessage = '';
    return true;
  }
  function edit(state) {
    if (state.screen !== 'lab' || (state.labStep !== 'predictionSaved' && state.labStep !== 'ready') || started(state)) return false;
    state.labStep = 'predict';
    return true;
  }
  function begin(state) {
    if (state.screen !== 'lab' || state.labStep !== 'predictionSaved' || !validRecord(state.predictionRecord) || started(state)) return false;
    state.predictionRecord = copy(state.predictionRecord);
    state.predictionRecord.startedAt = new Date().toISOString();
    writeRecord(state, state.predictionRecord);
    state.labStep = 'ready';
    return true;
  }
  function outcomes(reaction) {
    return { gas:reaction.obs.indexOf('gas') !== -1, precipitate:reaction.obs.indexOf('precipitate') !== -1, solidEnd:!!reaction.solidEnd, color:reaction.obs.indexOf('color') !== -1,
      tempRise:!!reaction.hasTempRise, tempFall:!!reaction.hasTempFall, temp:reaction.hasTempRise ? 'up' : reaction.hasTempFall ? 'down' : 'flat',
      colorWhere:window.MebiData && window.MebiData.colorWhere ? window.MebiData.colorWhere(reaction) : [] };
  }
  function matches(state) {
    var answers = state.predictionRecord && state.predictionRecord.answers;
    var actual = outcomes(state.activeReaction);
    return !!answers && items.every(function(item) { return answers[item.key].choice === (actual[item.key] ? 'yes' : 'no'); });
  }
  // Compact reagent chip (C style): small round icon, formula and the amount that will be mixed.
  // The full name and state stay available as the chip's accessible name and tooltip.
  function amountText(reagent) {
    var E = window.MebiExperiment;
    if (!E) return reagent.solid ? 'katı' : 'suda';
    return reagent.solid ? E.initialAmount(reagent).solidGrams.toLocaleString('tr-TR', { minimumFractionDigits:3, maximumFractionDigits:3 }) + ' g' : E.defaults.solutionMl + ' mL';
  }
  function reagentChipHTML(id) {
    var reagent = window.MebiData.getReagent(id);
    var kind = reagent.solid ? 'powder' : reagent.id === 'Cu(NO3)2' ? 'blue' : 'clear';
    var full = reagent.name + ' · ' + (reagent.solid ? 'katı toz' : 'sulu çözelti') + ' · ' + amountText(reagent);
    return '<div class="prediction-material" title="' + esc(full) + '" aria-label="' + esc(reagent.f + ', ' + full) + '"><span class="reagent-chip-icon is-' + kind + '" aria-hidden="true">' + window.MebiSVG.icon('flaskIc') + '</span><span class="reagent-chip-text" aria-hidden="true"><strong>' + esc(reagent.f) + '</strong><small>' + esc(amountText(reagent)) + '</small></span></div>';
  }
  // Teacher review: the prediction is made for (and saved with) one setup.
  function setupHTML(setup) {
    return setup ? '<p class="prediction-setup"><b>Bu tahmin şu koşul için:</b> ' + esc(setup.text) + '</p>' : '';
  }
  function reagentPairHTML(ids, label) {
    return '<div class="prediction-pair is-chips" role="group" aria-label="' + esc(label) + '">' + ids.map(function(id, index) { return (index ? '<span aria-hidden="true">+</span>' : '') + reagentChipHTML(id); }).join('') + '</div>';
  }
  function materialHTML(id) { return reagentChipHTML(id); }
  // A record answered with the single temperature question shows it once; older records keep two rows.
  function shownAnswers(answers) {
    var list = answers.temp ? questions : items;
    return list.map(function(item) { var a = answers[item.key]; return { item:item, choice:item.key === 'temp' ? tempLabel(a.choice) : label(a.choice), reason:a.reason }; });
  }
  function answersHTML(answers) {
    return shownAnswers(answers).map(function(row) { return '<div class="prediction-summary-row"><strong>' + row.item.label + '</strong><span class="prediction-answer">' + row.choice + '</span><p>' + esc(row.reason) + '</p></div>'; }).join('');
  }
  function historyHTML() {
    var records;
    try { records = readRecords(); } catch (error) { return ''; }
    if (!records.length) return '';
    return '<details class="prediction-history"><summary>Bu tarayıcıdaki tahmin kayıtları (' + records.length + ')</summary>' + records.slice().reverse().map(function(record) {
      return '<details class="prediction-history-record"><summary>' + record.pair.map(function(id) { return esc(window.MebiData.getReagent(id).f); }).join(' + ') + ' · ' + esc(new Date(record.createdAt).toLocaleString('tr-TR')) + ' · ' + (record.startedAt ? 'Deney öncesi kayıt' : 'Deney henüz başlamadı') + '</summary>' + answersHTML(record.answers) + '</details>';
    }).join('') + '</details>';
  }
  // The prediction kept when the condition is changed: readable in Seç, under the notice (closed at first).
  function keptHTML(record) {
    return record && record.answers ? '<details class="gallery-kept-prediction"><summary>Önceki tahminimi gör</summary>' + setupHTML(record.setup) + answersHTML(record.answers) + '</details>' : '';
  }
  function decisionListHTML(state) {
    var answers = state.predictionRecord.answers;
    return shownAnswers(answers).map(function(row) { return '<div class="dock-obs-chip is-locked"><span class="dock-chip-left"><span class="dock-chip-icon">' + window.MebiSVG.icon(row.item.icon) + '</span><span class="dock-chip-label">' + row.item.label + '</span></span><span class="dock-chip-status status-neutral">' + row.choice + '</span></div>'; }).join('');
  }
  /* Tahmin on the work desk (js/asamalar/tahmin.js): the same table, message and save button, without the
     old card shell. */
  function parts(state) {
    var html = render(state), saved = state.labStep === 'predictionSaved';
    var pick = function(re) { var m = html.match(re); return m ? m[0] : ''; };
    return {
      saved: saved,
      done: complete(state),
      total: questions.length,
      matrix: pick(/<table class="learning-matrix prediction-matrix">[\s\S]*?<\/table><div class="prediction-none">[\s\S]*?<\/div>/),
      message: '<p id="predictionMessage" class="prediction-message" role="alert">' + esc(state.predictionMessage) + '</p>',
      status: '<span id="predictionSavedStatus" class="prediction-saved-status" role="status" aria-live="polite">' + (saved ? window.MebiSVG.icon('helpCircle') + ' ' + SAVED_TEXT : '') + '</span>',
      button: pick(/<button type="button" id="beginExperimentButton"[\s\S]*?<\/button>/).replace('mebi-btn-sm', '').replace(' Kaydet ve Deney Aşamasına Geç', '<span>Kaydet ve Deney aşamasına geç</span>'),
      setup: window.MebiData.experimentSetup ? window.MebiData.experimentSetup(state.selectedSlot1, state.selectedSlot2) : null,
      pair: reagentPairHTML([state.selectedSlot1, state.selectedSlot2], 'Seçilen maddeler'),
      answers: state.predictionRecord ? answersHTML(state.predictionRecord.answers) : '',
      record: state.predictionRecord
    };
  }
  /* The first prediction screen again, from the saved record and locked: nothing can be chosen or typed. */
  function lockedMatrix(state) {
    var record = state.predictionRecord;
    if (!record) return '';
    var answers = copy(record.answers);
    // Records from before the single temperature question keep two rows.
    if (!answers.temp) answers.temp = { choice:answers.tempRise.choice === 'yes' ? 'up' : answers.tempFall.choice === 'yes' ? 'down' : answers.tempRise.choice === 'no' && answers.tempFall.choice === 'no' ? 'flat' : 'unsure', reason:answers.tempRise.reason };
    return parts(Object.assign({}, state, { predictionAnswers:answers })).matrix
      .replace(/<button type="button" class="sign-choice"/g, '<button type="button" disabled class="sign-choice"')
      .replace(/<textarea /g, '<textarea readonly ')
      .replace(/<input type="checkbox"/, '<input type="checkbox" disabled')
      .replace(/ data-action="[^"]*"/g, '');
  }
  function render(state) {
    var saved = state.labStep === 'predictionSaved';
    ensure(state);
    var content = '<table class="learning-matrix prediction-matrix"><caption class="sr-only">Her belirti için bir karar seç ve kısa gerekçeni yaz.</caption><colgroup><col class="learning-sign-col"><col class="learning-choice-col" span="3"><col></colgroup><thead><tr><th scope="col">Olası Belirti</th>' + options.map(function(option) { return '<th scope="col" class="learning-choice-heading">' + option.label + '</th>'; }).join('') + '<th scope="col">Kısa Gerekçem <small>· en fazla 240 karakter</small></th></tr></thead><tbody>' + questions.map(function(item) {
        var answer = state.predictionAnswers[item.key];
        var labelHTML = '<th scope="row"><div class="prediction-label"><span class="prediction-icon">' + window.MebiSVG.icon(item.icon) + '</span><div><strong>' + item.label + '</strong><small>' + esc(item.detail) + '</small></div></div></th>';
        var reasonHTML = '<td><label class="prediction-reason-label"><span class="sr-only">' + item.label + ' için kısa gerekçem</span><textarea class="prediction-reason" data-prediction-control="reason-' + item.key + '" data-reason-key="' + item.key + '" rows="2" maxlength="240" placeholder="' + item.prompt + '">' + esc(answer.reason) + '</textarea></label></td>';
        if (item.key === 'temp') {
          // Four round choices (↑ ↓ ≈ ?) over the three choice columns, same height as the other rows.
          return '<tr class="prediction-row prediction-temp-row">' + labelHTML + tempChoicesHTML({ key:'temp', rowLabel:item.label, groupLabel:item.label + ': ' + item.detail, current:answer.choice,
            action:'setPredictionChoice', controlAttr:'data-prediction-control', options:tempOptions.map(function(option) { return option.value === 'flat' ? Object.assign({ title:'Belirgin değişmez (fark ' + NOTICEABLE_TEXT + '’den az)' }, option) : option; }) }) + reasonHTML + '</tr>';
        }
        return '<tr class="prediction-row">' + labelHTML + options.map(function(option) {
          return '<td class="sign-cell">' + choiceButtonHTML({ value:option.value, action:'setPredictionChoice', arg:item.key + ':' + option.value, controlAttr:'data-prediction-control', control:item.key + '-' + option.value,
            aria:item.label + ': ' + option.label, title:option.label, glyph:option.glyph, pressed:answer.choice === option.value }) + '</td>';
        }).join('') + reasonHTML + '</tr>';
      }).join('') + '</tbody></table><div class="prediction-none"><label><input type="checkbox" data-prediction-control="none" data-action="togglePredictionNone"' + (allNo(state) ? ' checked' : '') + '>Hiçbiri — belirgin bir değişim beklemiyorum</label></div>';
    return '<section class="prediction-card" aria-labelledby="predictionTitle"><header class="learning-card-header"><div class="learning-header-copy"><div class="prediction-heading arena-stage-heading"><span class="prediction-eyebrow">' + window.MebiSVG.icon('helpCircle') + ' 2. Tahmin</span><h1 id="predictionTitle">Tepkime Belirtilerini Tahmin Et</h1></div><p class="prediction-intro">Maddeler karıştırıldığında hangi değişimlerin gözlenebileceğini tahmin et. Her kararını gerekçelendir.</p></div>' +
      reagentPairHTML([state.selectedSlot1, state.selectedSlot2], 'Seçilen maddeler') + '</header>' +
      setupHTML(window.MebiData.experimentSetup ? window.MebiData.experimentSetup(state.selectedSlot1, state.selectedSlot2) : null) +
      '<div class="prediction-content">' + content + '</div><p id="predictionMessage" class="prediction-message" role="alert">' + esc(state.predictionMessage) + '</p>' +
      '<footer class="prediction-footer"><div class="prediction-actions prediction-actions-full">' +
      '<div class="prediction-save-group">' +
      '<span id="predictionSavedStatus" class="prediction-saved-status" role="status" aria-live="polite">' + (saved ? window.MebiSVG.icon('helpCircle') + ' ' + SAVED_TEXT : '') + '</span>' +
      '<button type="button" id="beginExperimentButton" class="mebi-btn mebi-btn-primary mebi-btn-sm" data-action="beginExperiment" title="' + (complete(state) === questions.length || saved ? 'Deney aşamasına geç' : 'Önce ' + questions.length + ' belirti kararını tamamla') + '"' + (complete(state) !== questions.length && !saved ? ' disabled' : '') + '>' + window.MebiSVG.icon('save') + ' Kaydet ve Deney Aşamasına Geç</button></div></div></footer></section>';
  }
  function reviewHTML(state) {
    var record = state.predictionRecord;
    return '<section class="prediction-card prediction-review" aria-labelledby="predictionReviewTitle"><header class="learning-card-header"><div class="learning-header-copy"><div class="prediction-heading arena-stage-heading"><span class="prediction-eyebrow">2. Tahmin</span><h1 id="predictionReviewTitle">Kaydettiğim İlk Tahmin</h1></div><p class="prediction-intro">Deneyden önceki tahminin korunur. Yeni değerlendirmeni gözlem kartındaki karşılaştırma alanına yazabilirsin.</p></div>' +
      reagentPairHTML([state.selectedSlot1, state.selectedSlot2], 'Seçilen maddeler') + '</header>' + setupHTML(record && record.setup) + '<div class="prediction-content">' + (record ? answersHTML(record.answers) : '<p>Henüz tahmin kaydı yok.</p>') + '</div><footer class="prediction-footer"><button type="button" class="mebi-btn mebi-btn-primary mebi-btn-sm" data-action="closeStageReview">Kaldığım Aşamaya Dön</button></footer></section>';
  }
  function updateStatus(state) {
    var count = document.getElementById('predictionCompletion');
    var button = document.getElementById('savePredictionButton');
    var message = document.getElementById('predictionMessage');
    var beginButton = document.getElementById('beginExperimentButton');
    var savedStatus = document.getElementById('predictionSavedStatus');
    var saved = state.labStep === 'predictionSaved';
    var total = questions.length, isComplete = complete(state) === total;
    if (count) count.textContent = complete(state) + ' / ' + total + ' yanıtlandı';
    var bar = count && count.closest('.masa-ilerleme');
    if (bar) bar.style.setProperty('--oran', complete(state) / total);
    if (button) { button.disabled = !isComplete || saved; button.title = saved ? 'Tahmininiz kaydedildi. Bir yanıtı değiştirirsen yeniden kaydedebilirsin.' : 'Kararlarını ve gerekçeni tamamlayıp kaydet'; }
    if (beginButton) { beginButton.disabled = !isComplete && !saved; beginButton.title = (isComplete || saved) ? 'Deney aşamasına geç' : 'Önce ' + total + ' belirti kararını tamamla'; }
    if (savedStatus) savedStatus.innerHTML = saved ? window.MebiSVG.icon('helpCircle') + ' ' + SAVED_TEXT : '';
    if (message) message.textContent = state.predictionMessage;
  }
  function wireInputs(state) {
    document.querySelectorAll('.prediction-reason').forEach(function(input) {
      input.addEventListener('input', function() { if (setReason(state,input.dataset.reasonKey,input.value)) updateStatus(state); });
    });
    if (editable(state)) updateStatus(state);
  }
  window.MebiPrediction = { items:items, questions:questions, tempOptions:tempOptions, choiceButtonHTML:choiceButtonHTML, tempChoicesHTML:tempChoicesHTML, reagentPairHTML:reagentPairHTML, reset:reset, setChoice:setChoice, setReason:setReason, toggleNone:toggleNone, complete:complete, save:save, edit:edit, begin:begin,
    started:started, outcomes:outcomes, matches:matches, render:render, parts:parts, lockedMatrix:lockedMatrix, reviewHTML:reviewHTML, keptHTML:keptHTML, wireInputs:wireInputs, decisionListHTML:decisionListHTML };
})(window);
