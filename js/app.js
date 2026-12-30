/**
 * Tepkime Arenası - Uygulama ve Deney Motoru (app.js)
 * Tahmin, deney, gözlem ve taneciklere dayalı açıklama akışı.
 */

(function(window) {
  'use strict';

  /* ----------------- 1. UYGULAMA DURUMU (APPLICATION STATE) ----------------- */
  var S = {
    screen: 'menu',
    headerCollapsed: mobileHeaderDevice(),
    stageReview: null,
    particleInspection: null,
    explanationReview: null,
    isFilling: false,
    reagentPanelCollapsed: false,
    labSettingsOpen: false,
    labView: 'desk', // desk | wide
    searchQuery: '',
    categoryFilter: 'all',
    selectedSlot1: null,
    selectedSlot2: null,
    pendingRepeatPair: null,
    safetyNoticeOpen: false,
    safetyNoticeSeen: {},
    activeReaction: null,
    prediction: [],
    labStep: 'predict', // predict | predictionSaved | ready | pouring | reacting | observed
    poured: false,
    currentTemp: 22.0,
    resumeScreen: null, // lab | card | pool
    resumeLabStep: null, // predict | ready | pouring | reacting | observed
    collection: []
  };

  // The table colour and the dark room were retired: the room is always lit and the bench is
  // always the epoxy top. Old choices saved in the browser are dropped.
  try {
    localStorage.removeItem('three-faces-laboratory-lighting');
    localStorage.removeItem('three-faces-table-color');
  } catch (e) {}

  window.MebiPrediction.reset(S);
  window.MebiExperiment.reset(S, false);
  window.MebiObservation.reset(S);
  var HISTORY = [];
  var headerLayoutFrame = 0, headerResizeObserver = null, measuredHeader = null;
  var headerDeviceMode = mobileHeaderDevice();
  var headerScreenKey = null;
  function mobileHeaderDevice() {
    return window.innerWidth <= 900 || (window.innerWidth <= 1024 && window.innerHeight <= 650) ||
      (window.innerWidth <= 1366 && window.matchMedia && window.matchMedia('(pointer:coarse)').matches);
  }
  // One form per device: on desktop the full header is always open; on phones the step strip is always
  // there, and "Menü" opens the full header as a panel over the card (a scrim behind it closes it), so
  // nothing below moves.
  function headerOverlay() { return !S.headerCollapsed && mobileHeaderDevice(); }
  function syncStageHeader() {
    var shell = document.getElementById('mebiStageHeader');
    var recall = document.getElementById('mebiHeaderRecall');
    var overlay = headerOverlay();
    document.body.dataset.headerCollected = String(S.headerCollapsed);
    document.body.dataset.headerOverlay = String(overlay);
    var scrimHost = document.getElementById('app'), scrim = document.getElementById('mebiHeaderScrim');
    if (overlay && shell && scrimHost && !scrim) {
      scrim = document.createElement('div');
      scrim.id = 'mebiHeaderScrim'; scrim.className = 'mebi-header-scrim'; scrim.setAttribute('data-action', 'toggleStageHeader'); scrim.setAttribute('aria-hidden', 'true');
      scrimHost.appendChild(scrim);
    } else if (!overlay && scrim) scrim.remove();
    if (recall) recall.setAttribute('aria-expanded', String(overlay));
    if (shell) {
      shell.hidden = S.headerCollapsed;
      shell.inert = S.headerCollapsed;
      shell.classList.toggle('is-header-collected', S.headerCollapsed);
      var toggle = shell.querySelector('.mebi-stage-toggle');
      if (toggle) toggle.setAttribute('aria-expanded', String(!S.headerCollapsed));
    }
    if (recall) recall.hidden = !(S.headerCollapsed || overlay);
    var app = document.getElementById('app');
    if (app && app.style && app.style.setProperty) {
      var card = attachHeaderBand(app, shell, recall);
      var bar = overlay ? recall : shell && !shell.hidden ? shell : recall && !recall.hidden ? recall : null;
      var bottom = !bar ? 0 : bar === shell ? Math.max(shell.getBoundingClientRect().bottom,
        shell.querySelector('.mebi-stepper').getBoundingClientRect().bottom) : recall.getBoundingClientRect().bottom;
      // An attached card starts exactly where the band ends; free-standing panels keep a gap.
      // The observation strip hangs at the band's bottom and the side panels start below it.
      var gap = window.innerHeight < 650 ? 8 : 12;
      app.style.setProperty('--lab-band-bottom', Math.ceil(bottom) + 'px');
      // The work desk (css/10-yerlesim/ekranlar.css) reads it on the root: its panels start under the band.
      document.documentElement.style.setProperty('--lab-band-bottom', Math.ceil(bottom) + 'px');
      // The content column's edges (the header itself is full width): the experiment step's
      // measurement strip, the safety card and the step card line up with them.
      // On the root: the zoom tools live outside #app.
      var col = contentColumn(), root = document.documentElement.style;
      root.setProperty('--lab-band-left', col.left + 'px');
      root.setProperty('--lab-band-right', col.right + 'px');
      root.setProperty('--lab-band-width', col.width + 'px');
      // Yeni düzen (css/30-asamalar/deney.css): solda Ölçüm alanı, sağda adım kartı, ortada masa.
      // B sistemi (js/asamalar/deney.js): "masa"; eski Deney düzeni (gözlem, B2'ye kadar): "true".
      document.body.dataset.deneyDuzen = app.querySelector('.masa[data-asama="deney"]') ? 'masa' : String(app.dataset.screen === 'lab' && !!app.querySelector('.lab-experiment-heading, .observation-live-dock > .experiment-live-data'));
      var stripBelow = card && card.id === 'observationCard' && card.classList.contains('is-collapsed') ? card.offsetHeight + gap : 0;
      app.style.setProperty('--lab-card-top', Math.ceil(bottom + (card ? stripBelow : gap)) + 'px');
      app.dataset.headerManaged = 'true';
    }
  }
  // Yeni düzen: the content column. Cards are at most 1200px wide and centred; the header above
  // them is a full-width bar (css/10-yerlesim/baslik.css), so nothing is measured off the header.
  function contentColumn() {
    var cw = document.documentElement.clientWidth, inset = mobileHeaderDevice() ? 8 : 18;
    var w = Math.max(0, Math.min(1200, cw - 2 * inset)), left = Math.round((cw - w) / 2);
    return { left: left, width: Math.round(w), right: Math.round(cw - left - w) };
  }
  // Cards no longer join the header: they start a gap below it with their own corners. Only the
  // collapsed observation strip still hangs under the bar, at the content column's width.
  function attachHeaderBand(app) {
    Array.prototype.forEach.call(app.querySelectorAll('.is-header-attached'), function(el) { el.classList.remove('is-header-attached'); });
    var card = null;
    // The leaving card's copy (card swap) may carry this id again; its place is fixed by the swap.
    var obs = app.querySelector(':scope > #observationCard:not([data-floating-ghost])');
    if (obs) ['left', 'right', 'width', 'transform'].forEach(function(p) { obs.style.removeProperty(p); });
    if (obs && obs.classList.contains('is-collapsed') && obs.classList.contains('floating-card-enabled') && window.getComputedStyle(obs).display !== 'none') {
      var col = contentColumn();
      obs.style.setProperty('left', col.left + 'px', 'important');
      obs.style.setProperty('right', 'auto', 'important');
      obs.style.setProperty('width', col.width + 'px', 'important');
      obs.style.setProperty('transform', 'none', 'important');
      card = obs;
      card.classList.add('is-header-attached');
    }
    document.body.dataset.headerAttached = String(!!card);
    if (window.MebiExperiment && window.MebiExperiment.dockSafety) window.MebiExperiment.dockSafety();
    return card;
  }
  // Yeni düzen: the 3D laboratory is shown in the Deney stage only, and where the student looks at
  // the experiment again (the 3D particle view, watching the experiment again from Açıkla). The home
  // page keeps it as its picture. Elsewhere the page background shows (css/10-yerlesim/laboratuvar.css).
  function labShown() {
    if (S.stageReview) return false;
    if (S.particleInspection || S.explanationReview) return true;
    if (S.screen === 'menu') return true;
    // Comparison (js/asamalar/deney.js) is read on the plain page, without the lab.
    if (window.MebiDeney && S.screen === 'lab' && window.MebiDeney.karsilastiriyor(S)) return false;
    return S.screen === 'lab' && !/^(predict|predictionSaved)$/.test(S.labStep);
  }
  function scheduleStageLayout() {
    if (headerLayoutFrame) return;
    headerLayoutFrame = window.requestAnimationFrame(function() { headerLayoutFrame = 0; fitStageHeader(); });
  }
  function fitStageHeader() {
    var mobile = mobileHeaderDevice();
    if (mobile !== headerDeviceMode) { headerDeviceMode = mobile; S.headerCollapsed = mobile; }
    if (!mobile) S.headerCollapsed = false;
    syncStageHeader();
    var header = document.querySelector('.mebi-top-shell');
    if (window.ResizeObserver && header !== measuredHeader) {
      if (!headerResizeObserver) headerResizeObserver = new window.ResizeObserver(scheduleStageLayout);
      headerResizeObserver.disconnect(); measuredHeader = header;
      if (header) {
        headerResizeObserver.observe(header);
        var stepper = header.querySelector('.mebi-stepper');
        if (stepper) headerResizeObserver.observe(stepper);
      }
    }
    if (window.LabScene && window.LabScene.refreshLayout) window.LabScene.refreshLayout();
  }
  var fillToken = 0;
  function highlightSettingsGearOnce() {
    try {
      if (sessionStorage.getItem('mebi_settings_gear_highlighted')) return;
      sessionStorage.setItem('mebi_settings_gear_highlighted', 'true');
      setTimeout(function() {
        var triggers = document.querySelectorAll('.lab-settings-trigger');
        triggers.forEach(function(btn) {
          btn.classList.add('gear-attention-highlight');
        });
        setTimeout(function() {
          triggers.forEach(function(btn) {
            btn.classList.remove('gear-attention-highlight');
          });
        }, 5000);
      }, 450);
    } catch (e) {}
  }
  function enterPredictionScreen() {
    if (!S.selectedSlot1 || !S.selectedSlot2) return false;
    // Teacher review: the condition was chosen in the Seç step; the prediction is made for it.
    S.conditionNotice = ''; S.keptPrediction = null;
    S.activeReaction = window.MebiData.getReaction(S.selectedSlot1, S.selectedSlot2);
    S.stageReview = null;
    S.particleInspection = null;
    S.explanationReview = null;
    S.resumeScreen = null;
    S.resumeLabStep = null;
    S.experimentCompleted = false;
    S.showCompletionModal = false;
    S.benchAttention = false;
    S.labSettingsOpen = false;
    if (S.modelHelpTimeout) clearTimeout(S.modelHelpTimeout);
    S.modelHelpTimeout = null;
    S.explanation = null;
    S.particleModel = null;
    S.nonReaction = null;
    window.MebiPrediction.reset(S);
    window.MebiExperiment.reset(S, false);
    window.MebiObservation.reset(S);
    S.labStep = 'predict';
    S.poured = false;
    S.currentTemp = S.activeReaction.tempInit;
    S.screen = 'lab';
    S.reagentPanelCollapsed = true;
    highlightSettingsGearOnce();
    return true;
  }
  function safetyPairKey() {
    return [S.selectedSlot1, S.selectedSlot2].sort().join('|');
  }

  function finishSelection() {
    ++fillToken;
    S.isFilling = false;
    // A pair with a safety notice opens the card once; the footer chip reopens it.
    S.safetyNoticeOpen = false;
    if (S.selectedSlot1 && S.selectedSlot2 && window.MebiData.safetyNotice(S.selectedSlot1, S.selectedSlot2)) {
      if (!S.safetyNoticeSeen) S.safetyNoticeSeen = {};
      if (!S.safetyNoticeSeen[safetyPairKey()]) S.safetyNoticeOpen = true;
    }
    // Telefonda ikinci madde seçilince "Seçimin" paneli kendiliğinden açılır (güvenlik notu varsa o kapanınca).
    S.secimPaneliBekliyor = !!(S.selectedSlot1 && S.selectedSlot2);
    render(false);
    secimPaneliniAc();
  }
  function secimPaneliniAc() {
    if (!S.secimPaneliBekliyor || S.safetyNoticeOpen || S.screen !== 'pool' || !(S.selectedSlot1 && S.selectedSlot2)) return;
    S.secimPaneliBekliyor = false;
    if (window.MebiMasa && window.MebiMasa.ekran() !== 'masa') window.MebiMasa.cekmeceAc();
  }

  // Koleksiyonu yerel depolamadan yükle
  try {
    var savedCol = localStorage.getItem('tepkime_arenasi_collection');
    if (savedCol) {
      S.collection = JSON.parse(savedCol);
    }
  } catch (e) {
    S.collection = [];
  }

  // A reload (the browser's own, or the one "Basit laboratuvar" makes) keeps the experiment under way: it
  // travels in sessionStorage and is put back once, at the same step. Closing the tab ends it.
  var RESUME_KEY = 'mebi-simple-lab-resume', RESUME_LIMIT = 2 * 60 * 60 * 1000;
  function pourUnderWay(state) {
    var e = state.experiment;
    return /^(pouring|reacting)$/.test(state.labStep) || !!(e && state.labStep === 'ready' && (e.mode !== 'idle' || e.transfer > 0));
  }
  function keepExperimentForReload() {
    var skip = { collection:1, headerCollapsed:1, labSettingsOpen:1, simpleLabAsk:1, isFilling:1, modelHelpTimeout:1, saveTransition:1, stageReview:1 };
    var copy = JSON.parse(JSON.stringify(S, function(key, value) { return this === S && skip[key] ? undefined : value; }));
    if (copy.explanationReview) { if (copy.explanationReview.from !== 'observation') copy.screen = 'card'; copy.explanationReview = null; }
    if (copy.particleInspection) { if (/^(card|model)$/.test(copy.particleInspection.returnScreen)) copy.screen = copy.particleInspection.returnScreen; copy.particleInspection = null; }
    // A pour cannot be frozen half-way: it is done again. The first temperature stays read.
    if (pourUnderWay(copy)) {
      copy.pourAgain = true; copy.labStep = 'ready'; copy.poured = false;
      if (copy.resumeLabStep) copy.resumeLabStep = 'ready';
    }
    copy.condition = window.MebiData.reactionCondition(S.selectedSlot1, S.selectedSlot2);
    sessionStorage.setItem(RESUME_KEY, JSON.stringify({ at:Date.now(), state:copy }));
  }
  function restoreExperimentAfterReload() {
    var kept = null;
    try { kept = JSON.parse(sessionStorage.getItem(RESUME_KEY)); sessionStorage.removeItem(RESUME_KEY); } catch (e) {}
    var old = kept && kept.state, D = window.MebiData;
    if (!old || !(Date.now() - kept.at < RESUME_LIMIT)) return;
    if ((old.selectedSlot1 && !D.getReagent(old.selectedSlot1)) || (old.selectedSlot2 && !D.getReagent(old.selectedSlot2))) return;
    var fresh = S.experiment;
    if (old.condition) D.setReactionCondition(old.selectedSlot1, old.selectedSlot2, old.condition);
    if (old.activeReaction) old.activeReaction = D.getReaction(old.selectedSlot1, old.selectedSlot2);
    if (old.pourAgain) {
      fresh.reading = old.experiment.reading; fresh.safetyAccepted = !!old.experiment.safetyAccepted; old.experiment = fresh;
      old.currentTemp = old.activeReaction.tempInit;
    } else if (old.experiment) old.experiment.run = fresh.run;
    delete old.pourAgain; delete old.condition;
    Object.assign(S, old);
  }
  restoreExperimentAfterReload();
  // Phones may drop a page in the background without "pagehide", so it is also kept when it is hidden.
  function keepOnLeaving() {
    try {
      if (S.screen !== 'menu' || S.selectedSlot1 || S.selectedSlot2 || S.activeReaction) keepExperimentForReload();
      else sessionStorage.removeItem(RESUME_KEY);
    } catch (e) { /* storage closed or full: the page starts at the entrance */ }
  }
  window.addEventListener('pagehide', keepOnLeaving);
  document.addEventListener('visibilitychange', function() { if (document.hidden) keepOnLeaving(); });

  // Teacher review: a record's identity is pair + condition + pouring order + experiment id.
  // A new experiment is a new card (earlier evidence is never replaced); saving the same
  // experiment again keeps the earlier version in `revisions`.
  function collectionKey(pair, condition, first) { return pair + '|' + (condition || 'standart') + '|' + (first || ''); }
  function collectionExperimentId() {
    var p = S.predictionRecord;
    return p && p.id ? p.id : (window.crypto && window.crypto.randomUUID ? window.crypto.randomUUID() : Date.now() + '-' + Math.random().toString(36).slice(2));
  }
  function storeCollectionEntry(item) {
    item.key = collectionKey(item.pair, item.condition, item.first);
    item.savedAt = item.savedAt || new Date().toISOString();
    var index = S.collection.findIndex(function(c) { return c && c.experimentId && c.experimentId === item.experimentId && c.key === item.key; });
    if (index < 0) { S.collection.push(item); return; }
    var old = S.collection[index], previous = Object.assign({}, old); delete previous.revisions;
    item.revisions = (old.revisions || []).concat([previous]); if (old.selfAssessment && !item.selfAssessment) item.selfAssessment = old.selfAssessment; if (old.modelChange && !item.modelChange) item.modelChange = old.modelChange;
    S.collection[index] = item;
  }
  // Cards of the same pair, condition and order: their run number (1., 2. deney).
  function collectionRun(c) {
    var key = c.key || collectionKey(c.pair, c.condition, c.first), n = 0;
    for (var i = 0; i < S.collection.length; i++) { var o = S.collection[i]; if ((o.key || collectionKey(o.pair, o.condition, o.first)) === key) { n++; if (o === c) break; } }
    return n;
  }
  function collectionConditionLabel(c) {
    var ids = collectionReagentIds(c), D = window.MebiData, list = ids && D.reactionConditions ? D.reactionConditions(ids[0], ids[1]) : null;
    if (!list) return '';
    var spec = list.filter(function(x) { return x.id === (c.condition || list[0].id); })[0];
    return spec ? spec.short : '';
  }
  function collectionMetaText(c) {
    var parts = [], label = collectionConditionLabel(c), run = collectionRun(c);
    if (label) parts.push(label);
    if (run > 1) parts.push(run + '. deney');
    if (c.revisions && c.revisions.length) parts.push(c.revisions.length + ' önceki sürüm');
    return parts.join(' · ');
  }
  function collectionSiblings(c) {
    return S.collection.map(function(o, i) { return { o:o, i:i }; }).filter(function(x) { return x.o !== c && x.o.pair === c.pair; });
  }
  function storeCollectionItem(item, samePair) {
    var index = S.collection.findIndex(samePair);
    if (index < 0) S.collection.push(item);
    else S.collection[index] = item;
  }

  // An equation shows formula and physical state only; any colour goes on a note line under it.
  function equationHTML(text, tag) {
    var parts = window.MebiData.splitEquation(text);
    return '<' + tag + (tag === 'p' ? ' class="collection-detail-eq"' : '') + '>' + esc(parts.equation) +
      (parts.note ? '<small class="equation-color-note">' + esc(parts.note) + '</small>' : '') + '</' + tag + '>';
  }

  // The reset confirmation promises that every saved experiment record is gone; theme, sound and guide choices stay.
  function simpleLabSaved() { try { return localStorage.getItem('mebi-simple-lab') === 'true'; } catch (e) { return false; } }
  function simpleLabOn() { return simpleLabSaved() || !!(window.LabScene && window.LabScene.flat); }
  var RECORD_KEYS = ['tepkime_arenasi_predictions_v1', 'tepkime_arenasi_observations_v1', 'tepkime_arenasi_explanations_v1', 'tepkime_arenasi_particle_models_v1', 'tepkime_arenasi_nonreaction_v1'];
  function clearSavedRecords() {
    RECORD_KEYS.forEach(function(key) { try { localStorage.removeItem(key); } catch (e) {} });
    S.explanation = null;
    S.particleModel = null;
    S.nonReaction = null;
  }
  document.addEventListener('input', function(e) {
    var key = e.target && e.target.getAttribute && e.target.getAttribute('data-model-change'); if (!key) return;
    var p = key.split(':'), c = S.collection[Number(p[0])]; if (!c) return;
    c.modelChange = Object.assign({}, c.modelChange || {}); c.modelChange[p[1]] = e.target.value;
    saveCollectionToStorage();
  });
  function saveCollectionToStorage() {
    try {
      localStorage.setItem('tepkime_arenasi_collection', JSON.stringify(S.collection));
      return true;
    } catch (e) { return false; }
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  /* ----------------- 2. TOPBAR VE STEPPER HTML ----------------- */
  function topbarHTML(showNav, stage) {
    // Separate cards of one pair (other conditions, repeated runs) count as one discovered reaction.
    var discoveredPairs = {}; S.collection.forEach(function(item){ if (item && item.reaction!==false) discoveredPairs[item.pair || (item.r1 + '|' + item.r2)] = true; });
    var totalDiscovered = Object.keys(discoveredPairs).length;
    var totalReactions = 36; // Aktif kimyasal tepkime sayısı
    var pct = Math.min(100, Math.round((totalDiscovered / totalReactions) * 100));

    var isAudio = window.MebiAudio ? window.MebiAudio.isEnabled() : true;
    var isFs = !!(document.fullscreenElement || document.webkitFullscreenElement || document.mozFullScreenElement || document.msFullscreenElement);
    var curTheme = document.documentElement.getAttribute('data-theme') || 'light';
    var gearIcon = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<circle cx="12" cy="12" r="3"></circle>' +
      '<path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path>' +
    '</svg>';

    function settingsIcon(paths) {
      return '<svg class="lab-settings-row-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + paths + '</svg>';
    }
    function settingsSwitchRow(action, label, on, paths, hint) {
      return '<button type="button" class="lab-settings-row" role="switch" data-action="' + action + '" aria-checked="' + on + '">' +
        settingsIcon(paths) + '<span class="lab-settings-row-label">' + label + (hint ? '<small class="lab-settings-row-hint">' + hint + '</small>' : '') + '</span><i class="lab-settings-switch" aria-hidden="true"></i></button>';
    }
    var isDark = curTheme === 'dark';
    var showLabSettings = true;
    var settingsHTML = showLabSettings ? '<div class="lab-settings-wrap">' +
      '<button class="mebi-btn-icon mebi-btn-secondary lab-settings-trigger" data-action="toggleLabSettings" aria-expanded="' + S.labSettingsOpen + '" aria-controls="labSettingsPanel" title="Ayarlar" aria-label="Ayarlar">' +
        gearIcon +
      '</button>' +
      '<section id="labSettingsPanel" class="lab-settings-panel" aria-label="Ayarlar"' + (S.labSettingsOpen ? '' : ' hidden') + '>' +
        '<div class="lab-settings-heading"><strong>' + gearIcon + 'Ayarlar</strong><button type="button" data-action="closeLabSettings" aria-label="Ayarları kapat"><svg class="ikn" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg></button></div>' +

        '<div class="lab-settings-rows">' +
          settingsSwitchRow('toggleAudio', 'Ses', isAudio, '<path d="M11 5 6 9H3v6h3l5 4z"/>' + (isAudio ? '<path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>' : '<path d="m16 9 5 6M21 9l-5 6"/>')) +
          settingsSwitchRow('toggleFullscreen', 'Tam ekran', isFs, '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>') +
          '<div class="lab-settings-row is-static">' +
            settingsIcon(isDark ? '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>' : '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>') +
            '<span class="lab-settings-row-label">Görünüm</span>' +
            '<span class="lab-settings-seg" role="group" aria-label="Görünüm">' +
              '<button type="button"' + (isDark ? ' data-action="toggleTheme"' : '') + ' aria-pressed="' + !isDark + '">Aydınlık</button>' +
              '<button type="button"' + (isDark ? '' : ' data-action="toggleTheme"') + ' aria-pressed="' + isDark + '">Karanlık</button>' +
            '</span>' +
          '</div>' +
          settingsSwitchRow('toggleSimpleLab', 'Basit laboratuvar', simpleLabOn(), '<path d="M5 3.5h13M6.5 3.5V18a2.5 2.5 0 0 0 2.5 2.5h6a2.5 2.5 0 0 0 2.5-2.5V3.5M6.5 11h11M10 14.5h4"/>', 'Yavaş cihazlar için iki boyutlu') +
          (S.simpleLabAsk ? '<div class="lab-settings-ask" role="group" aria-label="Laboratuvar görünümünü değiştir">' +
            '<p>' + (pourUnderWay(S) ? 'Sayfa yenilenecek. Deneyin sürecek, yalnızca beheri yeniden dökeceksin.' : 'Sayfa yenilenecek, deneyin kaldığı yerden sürecek.') + '</p>' +
            '<button type="button" data-action="cancelSimpleLab">Vazgeç</button><button type="button" class="is-main" data-action="applySimpleLab">Yenile</button></div>' : '') +
          '<button type="button" class="lab-settings-row" data-action="openGuideDrawer">' +
            settingsIcon('<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5M9 8h6M9 12h4"/>') +
            '<span class="lab-settings-row-label">Laboratuvar Rehberi</span><span class="lab-settings-chevron" aria-hidden="true"><svg class="ikn" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9.5 6 6 6-6 6"/></svg></span>' +
          '</button>' +
        '</div>' +
      '</section></div>' : '';
      var toolsHTML = '<button class="mebi-btn mebi-btn-secondary mebi-btn-sm mebi-btn-icon-only mebi-home-btn" data-action="goHome" title="Ana sayfa" aria-label="Ana sayfa">' +
          '<span class="mebi-btn-badge">' + window.MebiSVG.icon('home') + '</span>' +
        '</button>' + settingsHTML +
        '<button class="mebi-btn mebi-btn-secondary mebi-btn-sm mebi-btn-icon-only' + (S.screen === 'collection' ? ' is-active' : '') + '" data-action="goCollection" title="Laboratuvar Günlüğü (' + totalDiscovered + ')" aria-label="Laboratuvar Günlüğü">' +
          '<span class="mebi-btn-badge">' + window.MebiSVG.icon('grid') + '</span>' +
        '</button>';

      var progressHTML = '<div class="mebi-progress-wrapper" title="Keşfedilen Tepkimeler: ' + totalDiscovered + ' / ' + totalReactions + ' (%' + pct + ')">' +
          '<span class="mebi-progress-star">' + window.MebiSVG.icon('star') + '</span>' +
          '<span class="mebi-progress-count">' + totalDiscovered + ' / ' + totalReactions + '<span class="mebi-progress-caption"> Keşif</span></span>' +
          '<div class="mebi-progress-bar-mini" role="progressbar" aria-label="Keşfedilen tepkimeler" aria-valuemin="0" aria-valuemax="' + totalReactions + '" aria-valuenow="' + totalDiscovered + '">' +
            '<div class="mebi-progress-fill-mini" style="width:' + pct + '%;"></div>' +
          '</div>' +
          '<span class="mebi-progress-percent">%' + pct + '</span>' +
        '</div>';
      return '<div id="mebiStageHeader" class="mebi-top-shell has-stage is-header-compact is-unified-header' + (S.headerCollapsed ? ' is-header-collected' : '') + '"' + (S.headerCollapsed ? ' hidden inert' : '') + '>' + stepperHTML(stage || 'pool', toolsHTML, progressHTML) + '</div>' +
        stepStripHTML(stage || 'pool');
  }

  var STEP_LABELS = ['Seç', 'Tahmin', 'Deney', 'Açıkla', 'Model'];
  function stepperIndex(step) {
    var order = { pool: 0, predict: 1, predictionSaved: 1, ready: 2, pouring: 2, reacting: 2, observed: 2, card: 3, model: 4 };
    return S.stageReview ? order[S.stageReview] : (order[step] || 0);
  }
  // Collected header: a thin strip on top of the card that still names the current step.
  // The same five steps as the open header, only smaller: the strip reads as the same bar, folded.
  function stepStripHTML(step) {
    var idx = stepperIndex(step), steps = '';
    for (var i = 0; i < STEP_LABELS.length; i++) {
      steps += '<span class="mebi-strip-step' + (i < idx ? ' is-done' : i === idx ? ' is-active' : '') + '"><i>' + (i < idx ? window.MebiSVG.icon('check') : i + 1) + '</i><b>' + STEP_LABELS[i] + '</b></span>';
    }
    var name = 'Adım ' + (idx + 1) + '/' + STEP_LABELS.length + ', ' + STEP_LABELS[idx];
    return '<button type="button" id="mebiHeaderRecall" class="mebi-header-recall mebi-step-strip" data-action="toggleStageHeader" aria-controls="mebiStageHeader" aria-expanded="false" aria-label="' + name + '. Menüyü aç" title="Menüyü aç"' + (S.headerCollapsed ? '' : ' hidden') + '>' +
      '<span class="mebi-strip-steps" aria-hidden="true">' + steps + '</span>' +
      '<span class="mebi-strip-more" aria-hidden="true">Menü' + window.MebiSVG.icon('down') + '</span>' +
    '</button>';
  }

  function stepperHTML(step, toolsHTML, progressHTML) {
    var steps = [
      { key: 'pool', label: 'Seç' },
      { key: 'predict', label: 'Tahmin' },
      { key: 'reacting', label: 'Deney' },
      { key: 'card', label: 'Açıkla' },
      { key: 'model', label: 'Model' }
    ];
    var available = availableStageIndex(), busy = stageNavigationBusy();
    var minimized = S.headerCollapsed;
    var idx = stepperIndex(step);
    var pctLine = (idx / (steps.length - 1)) * 100;

    var html = '<div class="mebi-stepper">' +
      '<span class="baslik-marka">' + window.MebiSVG.icon('flaskOutline') + '<b>Tepkime Arenası</b></span>' +
      '<div class="mebi-stepper-track" id="stageMainHeader">' +
        '<div class="mebi-step-line">' +
          '<div class="mebi-step-line-fill" style="width:' + pctLine + '%;"></div>' +
        '</div>';

    for (var i = 0; i < steps.length; i++) {
      var isDone = i < idx;
      var isActive = i === idx;
      var itemCls = isDone ? 'is-done' : (isActive ? 'is-active' : '');

      var enabled = i <= available && !busy;
      html += '<button type="button" class="mebi-step-item ' + itemCls + '" data-action="navigateStage" data-arg="' + i + '" title="' + (enabled ? steps[i].label + ' aşamasını aç' : busy ? 'Aktarım ve gözlem bekleme süresi bitince aşamalar açılır' : 'Önce önceki aşamaları tamamla') + '"' + (enabled ? '' : ' disabled') + (isActive ? ' aria-current="step"' : '') + '>' +
        '<div class="mebi-step-node">' +
          (isDone ? window.MebiSVG.icon('check') : (i + 1)) +
        '</div>' +
        '<div class="mebi-step-label">' + steps[i].label + '</div>' +
      '</button>';
    }

    html += '</div>' +
      progressHTML +
      (toolsHTML ? '<div class="mebi-stepper-inline-tools">' + toolsHTML + '</div>' : '') +
      // Phones only: closes the panel. On desktop the header stays open, so there is nothing to collect.
      (mobileHeaderDevice() ? '<button type="button" class="mebi-stage-toggle is-compact" data-action="toggleStageHeader" aria-controls="mebiStageHeader" aria-expanded="' + !minimized + '" title="Menüyü kapat" aria-label="Menüyü kapat">' + window.MebiSVG.icon('up') + '</button>' : '') +
    '</div>';
    return html;
  }
  function stageIndex() {
    if (S.screen === 'model' || S.screen === 'collection' && S.resumeScreen === 'model') return 4;
    if (S.explanationReview && S.screen === 'lab') return 3;
    if (S.particleInspection && S.particleInspection.returnScreen === 'model') return 4;
    if (S.particleInspection && S.particleInspection.returnScreen === 'card') return 3;
    if (S.screen === 'collection') return S.resumeScreen === 'card' ? 3 : S.resumeScreen === 'lab' ? 2 : 0;
    return S.screen === 'card' ? 3 : S.screen === 'lab' ? (/^(predict|predictionSaved)$/.test(S.labStep) ? 1 : 2) : 0;
  }
  function availableStageIndex() { return Math.max(stageIndex(),window.MebiModel.canEnter(S)?4:0); }
  function stageNavigationBusy() {
    return !!(S.experiment && (S.experiment.mode !== 'idle' || S.experiment.safetyOpen)) || /^(pouring|reacting)$/.test(S.labStep);
  }
  function stageReviewHTML() {
    if (S.stageReview === 'pool') {
      // Looking back at Seç from a later stage: the same desk, read-only, with a way back.
      return topbarHTML(true,'pool') + window.MebiSec.ekranHTML(S, galleryParts(true));
    }
    return topbarHTML(true,'predict') + window.MebiTahmin.incelemeHTML(S);
  }

  /* ----------------- 3. EKRANLAR (SCREENS) ----------------- */

  // EKRAN 1: AÇILIŞ MENÜSÜ (Görseldeki Mint Kimya Temalı 16:9 Yatay Kart)
  function entranceIcon(name) {
    return '<span class="entrance-icon" style="--entrance-icon:url(../assets/icons/phosphor/' + name + '.svg?v=58fbd5e45466)"></span>';
  }


  // "Kaldığın yer": which pair, which of the five stages, and one button back into it.
  function resumeCardHTML() {
    var lab = S.resumeLabStep || S.labStep;
    var stage = S.resumeScreen === 'model' ? 5 : S.resumeScreen === 'card' ? 4 : S.resumeScreen === 'lab' ? (/^(predict|predictionSaved)$/.test(lab) ? 2 : 3) : 1;
    var where = ['', 'Seç · maddelerin hazır', 'Tahmin · tahminini yazıyorsun', 'Deney · karıştırıyor ve gözlüyorsun', 'Açıkla · gözlemini açıklıyorsun', 'Model · tanecikleri ilişkilendiriyorsun'][stage];
    var a = window.MebiData.getReagent(S.selectedSlot1), b = window.MebiData.getReagent(S.selectedSlot2);
    var bar = '';
    for (var i = 1; i <= 5; i++) bar += '<i class="' + (i < stage ? 'is-done' : i === stage ? 'is-current' : '') + '"></i>';
    return '<div class="entrance-resume-card">' +
      '<span class="entrance-resume-kicker">Kaldığın yer</span>' +
      '<b class="entrance-resume-pair">' + esc(a ? a.f : '') + ' + ' + esc(b ? b.f : '') + '</b>' +
      '<span class="entrance-resume-where">' + stage + '. ' + where + '</span>' +
      '<span class="entrance-resume-bar" role="img" aria-label="5 aşamadan ' + stage + '. aşamadasın">' + bar + '</span>' +
      '<button type="button" class="arena-mint-pill-btn is-primary entrance-resume" data-action="resumeExperiment">' +
        '<span class="pill-btn-icon-wrap mint-icon" aria-hidden="true">' + entranceIcon('arrow-right') + '</span>' +
        '<span class="pill-btn-text">Devam et</span></button>' +
    '</div>';
  }

  function screenMenu() {
    var steps = [
      ['Maddeleri seç', 'flask'],
      ['Tahmin et ve gerekçelendir', 'chats-circle'],
      ['Karıştır', 'test-tube'],
      ['Gözle ve açıkla', 'eye'],
      ['Tanecikleri ilişkilendir', 'graph']
    ];
    var canResume = S.resumeScreen && S.resumeScreen !== 'menu' && S.resumeScreen !== 'collection' && S.selectedSlot1 && S.selectedSlot2;
    var actions = [
      ['goPool', canResume ? 'Yeni deney' : 'Deneye Başla', 'flask', canResume ? 'is-white' : 'is-primary'],
      ['goCollection', 'Laboratuvar Günlüğü', 'graph', 'is-white'],
      ['openGuideDrawer', 'Laboratuvar Rehberi', 'book-open', 'is-white']
    ];
    return '<section class="mebi-card arena-menu-card entrance-card" aria-labelledby="entranceTitle">' +
      '<div class="entrance-overview"><header class="entrance-brand">' +
        '<span class="entrance-brand-icon" aria-hidden="true">' + entranceIcon('flask') + '</span>' +
        '<div><h1 id="entranceTitle">Tepkime Arenası</h1>' +
        '<p>Maddeleri seç, karıştırmadan önce değişimi tahmin et.</p></div>' +
      '</header><ol class="entrance-journey">' + steps.map(function(step, index) {
        return '<li class="entrance-step entrance-step-' + (index + 1) + '">' +
          '<span class="entrance-step-number" aria-hidden="true">' + (index + 1) + '</span>' +
          '<span class="entrance-step-icon" aria-hidden="true">' + entranceIcon(step[1]) + '</span>' +
          '<span class="entrance-step-label">' + step[0] + '</span></li>';
      }).join('') + '</ol></div>' +
      '<nav class="entrance-menu" aria-label="Giriş menüsü">' + (canResume ? resumeCardHTML() : '') + actions.map(function(action) {
        return '<button type="button" class="arena-mint-pill-btn ' + action[3] + '" data-action="' + action[0] + '"' +
          (action[0] === 'goPool' ? ' data-arg="fromMenu"' : '') + '>' +
          '<span class="pill-btn-icon-wrap mint-icon" aria-hidden="true">' + entranceIcon(action[2]) + '</span>' +
          '<span class="pill-btn-text">' + action[1] + '</span>' +
          (action[3].indexOf('is-primary') === 0 && action[0] === 'goPool' ? '<span class="entrance-go" aria-hidden="true">' + entranceIcon('arrow-right') + '</span>' : '') + '</button>';
      }).join('') + '<button type="button" class="arena-mint-reset-link" data-action="resetExperiment">Sıfırla</button></nav>' +
      '</section>';
  }

  // EKRAN 2: MADDE HAVUZU (POOL)
  function reagentPanelHTML() {
    var locked = S.screen !== 'pool';
    var selectionComplete = !!(S.selectedSlot1 && S.selectedSlot2);
    var compactSelection = selectionComplete && S.reagentPanelCollapsed;
    var q = window.MebiData.foldTR(S.searchQuery);
    var cards = window.MebiData.REAGENTS.filter(function(r) {
      if (compactSelection) return r.id === S.selectedSlot1 || r.id === S.selectedSlot2;
      return (S.categoryFilter === 'all' || r.category === S.categoryFilter) &&
        (compactSelection || !q || window.MebiData.foldTR(r.name + ' ' + r.f).indexOf(q) !== -1);
    }).map(function(r) {
      var slot = S.selectedSlot1 === r.id ? 1 : (S.selectedSlot2 === r.id ? 2 : 0);
      var stateText = r.solid ? 'Katı' : 'Çözelti';
      var stateClass = r.solid ? 'is-solid' : 'is-solution';
      return '<button type="button" class="lab-reagent-card chem-' + esc(r.category) + (slot ? ' is-selected' : '') + (r.solid ? ' is-solid' : ' is-liquid') +
        '" data-action="clickReagent" data-arg="' + esc(r.id) + '" aria-pressed="' + !!slot + '" ' + (locked ? 'disabled' : '') + '>' +
        '<div class="lab-card-badges">' +
          '<span class="lab-card-state ' + stateClass + '">' + stateText + '</span>' +
          (slot ? '<span class="lab-slot-badge">' + slot + '</span>' : '') +
        '</div>' +
        '<span class="lab-card-copy"><strong>' + esc(r.f) + '</strong><span>' + esc(r.name) + '</span>' +
        '<small>' + (r.solid ? 'Beyaz katı toz' : (r.id === 'Cu(NO3)2' ? 'Mavi sulu çözelti' : 'Renksiz sulu çözelti')) + '</small></span>' +
        '</button>';
    }).join('');
    return '<aside class="lab-reagent-panel' + (S.reagentPanelCollapsed ? ' is-collapsed' : '') + (compactSelection ? ' has-selection-summary' : '') + ((!S.selectedSlot1 || !S.selectedSlot2) ? ' needs-selection' : '') + '" aria-label="Madde kartları">' +
      '<div class="lab-panel-heading"><button type="button" class="lab-panel-toggle" data-action="toggleReagentPanel" aria-controls="reagentPanelContent" aria-expanded="' + !S.reagentPanelCollapsed + '"><span>Maddelerini seç</span><span class="panel-chevron" aria-hidden="true"><svg viewBox="0 0 20 20"><path d="m5.5 12.5 4.5-4.5 4.5 4.5"/></svg></span></button>' +
      '<p class="lab-panel-hint">' + (locked ? 'Deney hazırlanmış durumda. Yeni deney için tepkenleri değiştir.' : 'İlk kart 1. behere, ikinci kart 2. behere doldurulur.') + '</p></div>' +
      '<div id="reagentPanelContent" class="lab-panel-content"' + (S.reagentPanelCollapsed && !compactSelection ? ' hidden' : '') + '>' +
      (compactSelection ? '<div class="lab-selection-summary-label">Seçilen maddeler</div>' : '<input id="poolSearchInput" class="lab-card-search" aria-label="Madde ara" placeholder="Ad veya formül ara" value="' + esc(S.searchQuery) + '" ' + (locked ? 'disabled' : '') + '>' +
      '<div class="lab-card-filters" aria-label="Madde kategorisi">' +
      [['all','Tümü'],['acid','Asit'],['base','Baz'],['salt','Tuz']].map(function(f) {
        return '<button type="button" data-action="setFilter" data-arg="' + f[0] + '" aria-pressed="' + (S.categoryFilter === f[0]) + '">' + f[1] + '</button>';
      }).join('') + '</div>') + '<div class="lab-reagent-list">' + (cards || '<p>Bu aramada madde bulunamadı.</p>') + '</div>' +
      (compactSelection && locked ? '<div class="lab-panel-footer lab-change-reactants"><button type="button" class="mebi-btn mebi-btn-secondary mebi-btn-sm new-experiment-btn" data-action="changeReactants">' + window.MebiSVG.icon('undo') + '<span>Tepkenleri Değiştir</span></button></div>' : '') +
      (compactSelection ? '' : '<div class="lab-panel-footer"><span>' + ((S.selectedSlot1 ? 1 : 0) + (S.selectedSlot2 ? 1 : 0)) + ' / 2 madde seçildi</span>' +
      '<button type="button" class="mebi-btn mebi-btn-secondary mebi-btn-sm" data-action="resetPool" title="Seçimleri temizle">Temizle</button></div>') + '</div></aside>';
  }

  function labSettingsHTML() { return ''; }

  function savedPairExists(first, second) {
    if (!first || !second || first === second) return false;
    function reagentId(value) {
      var reagent = window.MebiData.REAGENTS.find(function(r) { return r.id === value || r.f === value; });
      return reagent && reagent.id;
    }
    return S.collection.some(function(item) {
      if (!item || typeof item !== 'object') return false;
      var values = typeof item.pair === 'string' ? item.pair.split('|') : [];
      if (values.length !== 2 || !reagentId(values[0]) || !reagentId(values[1])) values = [item.r1, item.r2];
      var a = reagentId(values[0]), b = reagentId(values[1]);
      return a === first && b === second || a === second && b === first;
    });
  }

  function focusReagent(id) {
    var cards = document.querySelectorAll('.reagent-gallery-card');
    for (var i = 0; i < cards.length; i++) if (cards[i].getAttribute('data-arg') === id) { cards[i].focus({preventScroll:true}); break; }
  }

  function selectReagent(id) {
    if (window.MebiAudio) window.MebiAudio.playClick();
    if (S.selectedSlot1 === id) S.selectedSlot1 = null;
    else if (S.selectedSlot2 === id) S.selectedSlot2 = null;
    else if (!S.selectedSlot1) S.selectedSlot1 = id;
    else S.selectedSlot2 = id;
    // A newly chosen pair starts from the default (real 50 mL × 0,10 M) condition.
    if (S.selectedSlot1 && S.selectedSlot2 && window.MebiData.setReactionCondition) window.MebiData.setReactionCondition(S.selectedSlot1, S.selectedSlot2, null);
    S.conditionNotice = ''; S.keptPrediction = null;
    S.reagentPanelCollapsed = false;
    finishSelection();
  }

  function repeatPairDialogHTML() {
    var pending = S.pendingRepeatPair;
    if (!pending || S.screen !== 'pool') return '';
    var anchor = window.MebiData.getReagent(pending.first || pending.second);
    var candidate = window.MebiData.getReagent(pending.candidate);
    return '<dialog id="repeatPairDialog" class="gallery-repeat-dialog" aria-labelledby="repeatPairTitle" aria-describedby="repeatPairDescription">' +
      '<h2 id="repeatPairTitle">Bu madde çiftiyle daha önce deney yaptın</h2>' +
      '<p class="gallery-repeat-formulas">' + esc(anchor.f) + ' + ' + esc(candidate.f) + '</p>' +
      '<p id="repeatPairDescription">Bu madde çiftiyle yaptığın deney Laboratuvar Günlüğüne kaydedilmiş. Yeni deneyin ayrı bir kart olarak kaydedilir; önceki kaydın silinmez. Aynı maddelerle yeniden deney yapmak istiyor musun?</p>' +
      '<div class="gallery-repeat-actions"><button type="button" class="mebi-btn mebi-btn-secondary" data-action="cancelRepeatPair" autofocus>Vazgeç</button>' +
      '<button type="button" class="mebi-btn mebi-btn-primary" data-action="confirmRepeatPair">Evet, yeniden deney yap</button></div></dialog>';
  }

  var WARN_ICON = '<svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M7.13 2.3a1 1 0 0 1 1.74 0l5.4 9.5A1 1 0 0 1 13.4 13.3H2.6a1 1 0 0 1-.87-1.5l5.4-9.5zM8 5.5a.65.65 0 0 0-.65.65v2.7a.65.65 0 0 0 1.3 0v-2.7A.65.65 0 0 0 8 5.5zm0 5.6a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5z"/></svg>';
  // Pair-specific warning (lead salts, chlorine gas): a card that opens once per pair,
  // reopened from a chip in the selection bar. Icon + title + text, never colour alone.
  var SAFETY_RULE_ICONS = {
    teacher: '<circle cx="12" cy="7" r="3.2"/><path d="M5 20c.8-3.6 3.6-5.6 7-5.6s6.2 2 7 5.6"/>',
    glove: '<path d="M8 13V6a1.5 1.5 0 0 1 3 0v5M11 11V4.5a1.5 1.5 0 0 1 3 0V11M14 11V5.5a1.5 1.5 0 0 1 3 0V13M8 13l-1.6-2.1a1.6 1.6 0 0 0-2.6 1.9L7 18a5 5 0 0 0 4.2 2.4H13a4 4 0 0 0 4-4V13"/>',
    bin: '<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13"/><path d="M10 11v5M14 11v5"/>',
    home: '<path d="M4 11 12 4l8 7v9H4z"/><path d="M4 4l16 16"/>',
    gas: '<path d="M4 9c2-2 4 2 6 0s4 2 6 0 3 1 4 0M4 14c2-2 4 2 6 0s4 2 6 0 3 1 4 0"/>',
    screen: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>'
  };
  function safetyRuleIcon(key) {
    return '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (SAFETY_RULE_ICONS[key] || '') + '</svg>';
  }

  function safetyNoticeChipHTML() {
    var notice = window.MebiData.safetyNotice(S.selectedSlot1, S.selectedSlot2);
    if (!notice) return '';
    return '<button type="button" class="gallery-safety-chip is-' + notice.kind + '" data-action="openSafetyNotice" aria-haspopup="dialog" aria-label="Güvenlik notunu aç: ' + esc(notice.title) + '">' +
      WARN_ICON + '<span>Güvenlik notu</span></button>';
  }

  function safetyNoticeDialogHTML() {
    if (!S.safetyNoticeOpen || S.screen !== 'pool' || S.stageReview || S.pendingRepeatPair) return '';
    var notice = window.MebiData.safetyNotice(S.selectedSlot1, S.selectedSlot2);
    if (!notice) return '';
    var rules = (notice.rules || []).map(function(rule) {
      return '<li>' + safetyRuleIcon(rule[0]) + '<span>' + esc(rule[1]) + '</span></li>';
    }).join('');
    return '<dialog id="safetyNoticeDialog" class="safety-sheet is-' + notice.kind + '" aria-labelledby="safetyNoticeTitle" aria-describedby="safetyNoticeLead">' +
      '<span class="safety-sheet-grab" aria-hidden="true"></span>' +
      '<button type="button" class="safety-sheet-close" data-action="closeSafetyNotice" aria-label="Kapat"><svg class="ikn" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg></button>' +
      '<div class="safety-sheet-head"><span class="safety-sheet-icon" aria-hidden="true">' + WARN_ICON + '</span>' +
      '<div><p class="safety-sheet-eyebrow">' + esc(notice.eyebrow || 'Bu deneye özel güvenlik') + '</p>' +
      '<h2 id="safetyNoticeTitle">' + esc(notice.heading || notice.title) + '</h2></div></div>' +
      '<p id="safetyNoticeLead" class="safety-sheet-lead">' + esc(notice.lead || notice.text) + '</p>' +
      (rules ? '<ul class="safety-sheet-rules">' + rules + '</ul>' : '') +
      '<p class="safety-sheet-virtual">Sanal gösterim; gerçek deney yönergesi değildir.</p>' +
      '<button type="button" class="safety-sheet-ok" data-action="closeSafetyNotice" autofocus>Anladım</button>' +
      '<p class="safety-sheet-foot">Seçimin panelindeki “Güvenlik notu” ile yeniden açılır</p></dialog>';
  }

  function reagentGalleryHTML() {
    var q = window.MebiData.foldTR(S.searchQuery);
    var anchor = S.selectedSlot1 || S.selectedSlot2;
    var cards = window.MebiData.REAGENTS.filter(function(r) {
      return (S.categoryFilter === 'all' || r.category === S.categoryFilter) &&
        (!q || window.MebiData.foldTR(r.id + ' ' + r.name + ' ' + r.f).indexOf(q) !== -1);
    }).map(function(r) {
      var slot = S.selectedSlot1 === r.id ? 1 : (S.selectedSlot2 === r.id ? 2 : 0);
      var appearance = r.solid ? 'powder' : (r.id === 'Cu(NO3)2' ? 'blue' : 'clear');
      var description = r.solid ? 'Beyaz katı toz' : (appearance === 'blue' ? 'Mavi sulu çözelti' : 'Renksiz sulu çözelti');
      var completed = savedPairExists(anchor, r.id);
      return '<button type="button" class="reagent-gallery-card' + (slot ? ' is-selected' : '') + (completed ? ' is-previously-tested' : '') +
        '" data-action="clickReagent" data-arg="' + esc(r.id) + '" aria-pressed="' + !!slot +
        '" aria-label="' + esc(r.f + ', ' + r.name + ', ' + description + (r.hazard ? ', uyarı: ' + r.hazard.toLocaleLowerCase('tr') : '') + (slot ? ', ' + slot + '. beher seçildi' : '') + (completed ? ', bu madde çifti daha önce denendi ve günlüğe kaydedildi' : '')) + '">' +
        '<span class="reagent-card-visual is-' + appearance + '">' +
          '<img src="image/reagents/' + appearance + '.webp?v=58fbd5e45466" width="640" height="440" alt="" decoding="async" draggable="false">' +
          (slot ? '<span class="reagent-card-slot" aria-hidden="true">' + slot + '</span>' : '') +
        '</span><span class="reagent-card-caption">' +
          // A hazard chip takes a second tag row, so the history badge moves beside the formula to keep the card's height.
          (completed && r.hazard
            ? '<span class="reagent-card-title-row"><strong>' + esc(r.f) + '</strong><span class="reagent-card-history">Daha önce denendi</span></span>'
            : '<strong>' + esc(r.f) + '</strong>' + (completed ? '<span class="reagent-card-history">Daha önce denendi</span>' : '')) + '<span>' + esc(r.name) + '</span>' +
        '<span class="reagent-card-tags" aria-hidden="true"><span class="reagent-chip is-' + esc(r.category) + '">' + ({ acid: 'Asit', base: 'Baz', salt: 'Tuz' }[r.category] || '') + '</span>' +
        '<span class="reagent-chip is-state">' + (r.solid ? 'katı toz' : 'suda') + '</span>' +
        (r.hazard ? '<span class="reagent-chip is-hazard">' + WARN_ICON + esc(r.hazard) + '</span>' : '') + '</span></span></button>';
    }).join('');
    return cards;
  }

  /* Seç on the work desk (js/asamalar/sec.js): the pieces the gallery is made of. review: looking back
     from a later stage, so nothing can be changed. */
  function galleryParts(review) {
    var off = review ? ' disabled' : '';
    var cards = reagentGalleryHTML();
    if (review) cards = cards.replace(/data-action="clickReagent"/g, 'disabled data-action="clickReagent"');
    var count = (S.selectedSlot1 ? 1 : 0) + (S.selectedSlot2 ? 1 : 0);
    return {
      review: !!review,
      count: count,
      tools: '<label class="gallery-search"><span class="sr-only">Madde ara</span>' +
        '<input id="poolSearchInput" type="search" placeholder="Ad veya formül ara"' + off + ' value="' + esc(S.searchQuery).replace(/"/g, '&quot;') + '"></label>' +
        '<div class="gallery-filters" role="group" aria-label="Madde kategorisi">' +
        [['all','Tümü'],['acid','Asit'],['base','Baz'],['salt','Tuz']].map(function(f) {
          return '<button type="button"' + off + ' data-action="setFilter" data-arg="' + f[0] + '" aria-pressed="' + (S.categoryFilter === f[0]) + '">' +
            (f[0] !== 'all' ? '<span class="gallery-filter-dot is-' + f[0] + '" aria-hidden="true"></span>' : '') + f[1] + '</button>';
        }).join('') + '</div>',
      grid: '<div class="sec-izgara" aria-label="Madde kartları">' + (cards || '<p class="gallery-empty">Bu aramada madde bulunamadı.</p>') + '</div>',
      setup: count === 2 && !review ? gallerySetupHTML(count) : '',
      safetyChip: safetyNoticeChipHTML(),
      actions: review
        ? '<button type="button" class="mebi-btn mebi-btn-secondary" data-action="changeReactants">Yeni maddeler seç</button>' +
          '<button type="button" class="mebi-btn mebi-btn-primary gallery-continue" data-action="closeStageReview">Kaldığım aşamaya dön <span aria-hidden="true">→</span></button>'
        : '<button type="button" class="mebi-btn mebi-btn-secondary sec-temizle" data-action="resetPool"' + (!count ? ' disabled' : '') + '>Temizle</button>' +
          '<button type="button" class="mebi-btn mebi-btn-primary gallery-continue" data-action="startExperiment"' + (count !== 2 || S.isFilling ? ' disabled' : '') +
          '>Tahmin aşamasına geç <span aria-hidden="true">→</span></button>'
    };
  }

  // Teacher review: the condition (concentration) and the beaker order are fixed here, before
  // the prediction, and saved with it.
  function gallerySetupHTML(count) {
    if (count !== 2) return '';
    var D = window.MebiData, list = D.reactionConditions && D.reactionConditions(S.selectedSlot1, S.selectedSlot2);
    if (!list) return '';
    var current = D.reactionCondition(S.selectedSlot1, S.selectedSlot2), setup = D.experimentSetup(S.selectedSlot1, S.selectedSlot2);
    return '<div class="gallery-setup" role="group" aria-label="Deney koşulu"><span class="gallery-setup-label">Deney koşulu</span>' +
      '<span class="gallery-setup-choices">' + list.map(function(c) {
        return '<button type="button" data-action="setSelectionCondition" data-arg="' + esc(c.id) + '" aria-pressed="' + (c.id === current) + '" title="' + esc(c.label) + '">' + esc(c.short) + '</button>';
      }).join('') + '</span><span class="gallery-setup-text">' + esc(setup.items.map(function(i) { return i.slot + '. beher: ' + i.f + ' ' + i.amount; }).join(' · ')) + ' · 2. beher 1. behere aktarılır</span>' +
      (S.conditionNotice ? '<span class="gallery-setup-notice" role="status">' + esc(S.conditionNotice) + '</span>' + window.MebiPrediction.keptHTML(S.keptPrediction) : '') + '</div>';
  }

  function selectionLabelHTML(id, slot, elementId) {
    var r = window.MebiData.getReagent(id);
    return '<div class="' + (slot === 1 ? 'vessel-main-wrap' : 'vessel-drag-wrap') + '" id="' + elementId + '">' +
      '<div class="selection-vessel">' + window.MebiSVG.renderBeakerSVG(r, !r) + '</div>' +
    '</div>';
  }

  function screenPool() {
    return topbarHTML(true, 'pool') + window.MebiSec.ekranHTML(S, galleryParts(false));
  }

  function screenLab() {
    if (S.particleInspection && window.MebiParticleInspection.eligible(S)) {
      return topbarHTML(true, S.particleInspection.returnScreen === 'model' ? 'model' : S.particleInspection.returnScreen === 'card' ? 'card' : 'observed') + (window.MebiAcikla && window.MebiAcikla.tanecikHTML ? window.MebiAcikla.tanecikHTML(S) : window.MebiParticleInspection.panelHTML(S));
    }
    if (S.labStep === 'predict' || S.labStep === 'predictionSaved') {
      return topbarHTML(true, S.labStep) + window.MebiTahmin.ekranHTML(S);
    }
    if (S.labStep === 'observed' && !S.explanationReview && !window.MebiObservation.get(S).labVisible && !(window.MebiDeney && window.MebiDeney.kapsar(S))) {
      return topbarHTML(true, 'observed') + window.MebiObservation.render(S);
    }
    var r1 = window.MebiData.getReagent(S.selectedSlot1);
    var r2 = window.MebiData.getReagent(S.selectedSlot2);
    var rx = S.activeReaction || window.MebiData.getReaction(S.selectedSlot1, S.selectedSlot2);

    var isReacting = (S.labStep === 'reacting' || S.labStep === 'observed');
    var isPoured = S.poured || isReacting;
    var isR1Solid = (r1 && r1.solid);
    var isR2Solid = (r2 && r2.solid);

    // Sıvı Rengi (Gerçek Görünüm)
    var liquidColor = 'rgba(255, 255, 255, 0.16)';
    if (isReacting && rx.toColor) {
      liquidColor = rx.toColor;
    } else if (r1.id === 'Cu(NO3)2' || (isPoured && r2.id === 'Cu(NO3)2')) {
      liquidColor = '#0284c7';
    }

    var precipColor = rx.precipColor || '#ffffff';

    var thermoHeight = 25;
    if (isReacting) thermoHeight = Math.min(85, Math.max(15, 25 + (rx.tempFinal - rx.tempInit) * 6));

    var bubblesHTML = '';
    var surfaceFizzHTML = '';
    if (isReacting && rx.obs.indexOf('gas') > -1) {
      surfaceFizzHTML = '<div class="surface-fizz"></div>';
      var bLefts = [15, 28, 42, 54, 66, 22, 35, 48, 60, 18, 32, 50, 64];
      for (var i = 0; i < bLefts.length; i++) {
        var sz = 6 + (i % 4) * 3.5;
        bubblesHTML += '<div class="bubble-item" style="left:' + bLefts[i] + '%;width:' + sz + 'px;height:' + sz + 'px;animation-delay:' + (i * 0.14) + 's;animation-duration:' + (0.9 + (i % 3) * 0.3) + 's;"></div>';
      }
    }

    var vaporHTML = '';
    if (isReacting && rx.obs.indexOf('gas') > -1) {
      vaporHTML = '<div class="gas-vapor-container">' +
        '<div class="vapor-cloud" style="--drift-x:-12px;animation-delay:0s;"></div>' +
        '<div class="vapor-cloud" style="--drift-x:8px;animation-delay:0.4s;"></div>' +
        '<div class="vapor-cloud" style="--drift-x:-5px;animation-delay:0.9s;"></div>' +
      '</div>';
    }

    var precipHTML = '';
    if (isReacting && rx.obs.indexOf('precipitate') > -1) {
      precipHTML = '<div class="precip-sludge" style="height:32%;background:' + precipColor + 'cc;"></div>';
      var pLefts = [18, 32, 45, 58, 25, 40, 52];
      for (var j = 0; j < pLefts.length; j++) {
        precipHTML += '<div class="precip-flake" style="left:' + pLefts[j] + '%;background:' + precipColor + ';animation-delay:' + (j * 0.2) + 's;"></div>';
      }
    }

    // Sabit Beher İçerik Katmanı (Katı Toz ve Sıvı Reaksiyon Modeli)
    var mainInteriorHTML = '';
    if (isR1Solid) {
      if (!isPoured) {
        mainInteriorHTML = '<div class="main-beaker-powder" id="mainPowder"></div>';
      } else {
        if (isR2Solid) {
          mainInteriorHTML = '<div class="main-beaker-powder" id="mainPowder" style="height:55%;"></div>' +
            (isReacting ? '<div id="flaskLiquid" style="position:absolute;bottom:0;left:0;right:0;height:55%;background:transparent;">' + surfaceFizzHTML + bubblesHTML + precipHTML + '</div>' : '');
        } else {
          mainInteriorHTML = '<div class="main-beaker-powder' + (isReacting && rx.obs.indexOf('gas') > -1 ? ' reacting' : '') + '" id="mainPowder"></div>' +
            '<div id="flaskLiquid" style="position:absolute;bottom:0;left:0;right:0;height:72%;background:' + liquidColor + ';transition:all 1.4s ease;box-shadow:inset 0 0 20px rgba(0,0,0,0.25);">' +
              surfaceFizzHTML + bubblesHTML + precipHTML +
            '</div>';
        }
      }
    } else {
      if (!isPoured) {
        mainInteriorHTML = '<div id="flaskLiquid" style="position:absolute;bottom:0;left:0;right:0;height:46%;background:' + liquidColor + ';transition:all 1.4s ease;box-shadow:inset 0 0 20px rgba(0,0,0,0.25);">' +
          surfaceFizzHTML + bubblesHTML + precipHTML +
        '</div>';
      } else {
        var powderSettledHTML = isR2Solid ? '<div class="main-beaker-powder settled" id="mainPowder"></div>' : '';
        mainInteriorHTML = powderSettledHTML +
          '<div id="flaskLiquid" style="position:absolute;bottom:0;left:0;right:0;height:72%;background:' + liquidColor + ';transition:all 1.4s ease;box-shadow:inset 0 0 20px rgba(0,0,0,0.25);">' +
            surfaceFizzHTML + bubblesHTML + precipHTML +
          '</div>';
      }
    }

    // Durum ve Sensör Barı Metinleri (Yönerge standartları)
    var statusTitle = '2. Aşama: Olası Değişimleri Tahmin Edin';
    var dotClass = '';
    if (S.labStep === 'ready') {
      statusTitle = '3. Aşama: Beheri Dökün';
    } else if (S.labStep === 'pouring') {
      statusTitle = 'Maddeler Karıştırılıyor...';
      dotClass = 'dot-reacting';
    } else if (S.labStep === 'reacting') {
      statusTitle = 'Maddeler Karıştırılıyor ve Tepkime Gerçekleşiyor...';
      dotClass = 'dot-reacting';
    } else if (S.labStep === 'observed') {
      statusTitle = 'Tepkime Tamamlandı - Gözlem ve Kanıt Analizi';
      dotClass = 'dot-done';
    }

    // Deney Masası Sağ Kontrol ve Gözlem Dock'u (Frosted Glass Panel)
    var dockHTML = '';

    if (S.labStep === 'ready') {
      dockHTML = window.MebiExperiment.pourCardHTML(S);
    } else if (S.labStep === 'pouring' || S.labStep === 'reacting') {
      dockHTML = window.MebiExperiment.liveCardHTML(S);
      // Elapsed time and the progress bar update in place once the card is in the DOM.
      setTimeout(function() { window.MebiExperiment.tickLive(S); }, 0);
    } else if (S.labStep === 'observed') {
      dockHTML = S.explanationReview ? window.MebiExperiment.reviewCardHTML(S) : window.MebiObservation.deskHTML(S);
    }

    // Deney Tezgahı: iki boyutlu yedek tezgâh (3B sahne açılamazsa görünür).
    var benchStageHTML =
          '<div class="bench-stage">' +
            (window.LabScene && window.LabScene.available ? '' : '<p class="lab-2d-note" role="note"><b>Üç boyutlu (3B) sahne bu cihazda açılamadı.</b> İki boyutlu görünüm aynı gözlem verilerini gösterir.</p>') +
            '<div class="bench-items">' +
              // Sabit Beher
              '<div class="vessel-main-wrap" id="mainVessel">' +
                vaporHTML +
                '<div class="main-beaker-glass">' +
                  // 1. Gerçek Borosilikat Beher Arka Camı ve Ağız Arka Çizgisi (z-index: 2)
                  window.MebiSVG.renderRealisticMainBeakerBackSVG() +

                  // 2. Sıvı ve Reaksiyon Haznesi (z-index: 5)
                  '<div class="main-beaker-interior">' +
                    mainInteriorHTML +
                  '</div>' +

                  // 3. Dijital Laboratuvar Termometresi (Prob beherin içinde, Gösterge beherin biraz üstünde)
                  '<div class="digital-thermo-wrap" id="digitalThermoWrap">' +
                    '<div class="digital-thermo-head' + ((isReacting && window.MebiData.showsHeating(rx)) ? ' is-heating' : '') + '" id="digitalThermoHead">' +
                      '<div class="digital-lcd-display">' +
                        '<div class="digital-head-top">' +
                          '<span class="digital-brand-label">DIGITAL TEMP</span>' +
                          '<span class="digital-status-led-wrap">REC <span class="digital-status-led" id="digitalStatusLed"></span></span>' +
                        '</div>' +
                        '<div class="digital-temp-center">' +
                          '<span class="digital-temp-value" id="digitalTempValue">' + S.currentTemp.toFixed(1).replace('.', ',') + '</span>' +
                          '<span class="digital-temp-unit">°C</span>' +
                        '</div>' +
                        '<div class="digital-head-bottom">' +
                          '<span class="digital-sub-label">MEBİ KİMYALAB - SENSÖR T1</span>' +
                        '</div>' +
                      '</div>' +
                      '<div class="digital-head-screws"><div class="screw"></div><div class="screw"></div></div>' +
                    '</div>' +
                    '<div class="digital-probe-collar"></div>' +
                    '<div class="digital-probe-stem">' +
                      '<div class="digital-probe-ticks"></div>' +
                    '</div>' +
                    '<div class="digital-probe-tip"></div>' +
                  '</div>' +

                  // 4. Gerçek Borosilikat Cam Beher Ön Modeli (Ön ağız kavisi, Boro 3.3 emaye skala, parlamalar - z-index: 8)
                  window.MebiSVG.renderRealisticMainBeakerGlassSVG() +
                '</div>' +
              '</div>' +

              // Dökülecek Beher
              '<div class="vessel-drag-wrap' + (S.labStep === 'pouring' ? ' pouring' : '') + '" id="dragReagentWrap">' +
                '<div class="drag-beaker' + (S.labStep === 'pouring' ? ' pouring' : '') + '" id="dragBeaker">' +
                  
                  (isR2Solid
                    ? '<div class="drag-powder" style="height:' + (isPoured ? '0%' : '60%') + ';"></div>'
                    : '<div class="drag-liquid" style="background:' + (r2.id === 'Cu(NO3)2' ? '#0284c7' : 'rgba(232, 244, 253, 0.55)') + ';height:' + (isPoured ? '0%' : '65%') + ';"></div>'
                  ) +
                  window.MebiSVG.renderRealisticDragBeakerGlassSVG() +
                  '<div class="pour-stream' + (isR2Solid ? ' powder-stream' : '') + (S.labStep === 'pouring' ? ' active' : '') + '" id="pourStream"></div>' +
                '</div>' +
              '</div>' +
            '</div>' +
          '</div>';

    // Yeni düzen (B sistemi): dökmeden önce ve tepkime sürerken Deney, çalışma masası iskeletinde
    // çizilir (js/asamalar/deney.js). Gözlem durumu B2'ye kadar aşağıdaki eski kartta kalır.
    if (window.MebiDeney && window.MebiDeney.kapsar(S)) {
      return topbarHTML(true, S.explanationReview && S.explanationReview.from !== 'observation' ? 'card' : S.labStep) +
        window.MebiDeney.ekranHTML(S, '<div class="mebi-card lab-workspace lab-workspace--masa"><div class="lab-bench" id="labBenchContainer">' + benchStageHTML + labSettingsHTML() + '</div></div>') +
        window.MebiExperiment.safetyHTML(S);
    }

    var html = topbarHTML(true, S.explanationReview && S.explanationReview.from !== 'observation' ? 'card' : S.labStep) +
      '<div class="mebi-card lab-workspace">' +
        '<div class="lab-experiment-heading">' +
          window.MebiExperiment.cardHTML(S.explanationReview ? window.MebiExperiment.replayState(S,0) : S) +
        '</div>' +
        '<div class="lab-bench" id="labBenchContainer">' + benchStageHTML +
          dockHTML + labSettingsHTML() +
        '</div>';

    html += '</div>' + window.MebiExperiment.safetyHTML(S);
    return html;
  }

  // Evidence and particle relationships replace the former report, quiz and model cards.
  function screenCard() {
    if (!window.MebiExplanation.eligible(S)) return screenLab();
    return topbarHTML(true, 'card') + window.MebiAcikla.aciklaHTML(S);
  }
  function screenModel() {
    if (!window.MebiModel.canEnter(S)) return screenCard();
    return topbarHTML(true,'model') + window.MebiAcikla.modelHTML(S);
  }

  // EKRAN 6: KOLEKSİYON (COLLECTION)
                function getCollectionCardCategory(c) {
    if (c.typeCategory) return c.typeCategory;
    var rx = collectionReaction(c); if (rx && rx.typeCategory) return rx.typeCategory;
    var t = (c.type || '').toLowerCase();
    if (t.indexOf('çökelme') >= 0 || t.indexOf('c - çökelme') >= 0) return 'ppt';
    if (t.indexOf('asit-baz') >= 0 || t.indexOf('asit') >= 0) return 'acidbase';
    if (t.indexOf('redoks') >= 0 || t.indexOf('yükseltgenme') >= 0) return 'redox';
    if (t.indexOf('kompleks') >= 0) return 'complex';
    return 'none';
  }

  // Collection = laboratory log: a calm card grid and a detail panel (desktop) or detail page (phones).
  var COLLECTION_TYPES = { ppt: ['Çökelme', '#16a34a'], acidbase: ['Asit-baz', '#e11d48'], redox: ['Yükseltgenme–indirgenme', '#7c3aed'], complex: ['Kompleksleşme', '#0891b2'], none: ['Belirgin değişim gözlenmedi', '#94a3b8'] };
  function collectionReagentIds(c) {
    function id(value) { var r = window.MebiData.REAGENTS.find(function(x) { return x.id === value || x.f === value; }); return r && r.id; }
    var values = typeof c.pair === 'string' ? c.pair.split('|') : [];
    if (values.length !== 2 || !id(values[0]) || !id(values[1])) values = [c.r1, c.r2];
    var a = id(values[0]), b = id(values[1]);
    if (!a || !b) return null;
    // Keep the order the experiment was carried out in (the first beaker is the one poured into).
    return c.first === b ? [b, a] : [a, b];
  }
  function collectionReaction(c) {
    var ids = collectionReagentIds(c);
    try { return ids ? window.MebiData.getReaction(ids[0], ids[1], c.condition || null) : null; } catch (e) { return null; }
  }
  function collectionCategories(c, rx) {
    var list = rx && rx.typeCategories && rx.typeCategories.length ? rx.typeCategories : [getCollectionCardCategory(c)];
    return list.filter(function(k) { return COLLECTION_TYPES[k]; });
  }
  function collectionDots(cats) {
    return '<span class="collection-dots" aria-hidden="true">' + cats.map(function(k) { return '<i style="background:' + COLLECTION_TYPES[k][1] + '"></i>'; }).join('') + '</span>';
  }
  function collectionTypeLabel(c, rx) {
    if (rx) return window.MebiData.typeText(rx);
    var text = c.type || '';
    // Drop the category letters ("A — ", "… ve B — …") everywhere, not only at the start.
    return text.replace(/(^|\s)[A-E]\s*[—–]\s*/g, '$1');
  }
  function collectionSummaryHTML(rx, none) {
    var rows = [];
    if (rx && !none) {
      // Order-dependent products (e.g. HCl–Na₂CO₃): say which way it was poured.
      if (rx.orderText) rows.push(['Aktarım sırası', rx.orderText]);
      if (rx.products) rows.push(['Oluşanlar', rx.products]);
      if (rx.netIonic) rows.push(['Net iyon denklemi', rx.netIonic, true]);
      // Only when a precipitate forms on the way: the same steps as the equation page and the particle view.
      var chain = (rx.typeCategories || []).indexOf('ppt') > -1 && (rx.typeCategories || []).indexOf('complex') > -1 && window.MebiExplanationModel.transientStepsOf(rx.mainProductSymbol);
      if (chain) rows.push(['Ara basamaklar', chain.steps.map(function(t, i) { return '<span class="collection-step">' + (i + 1) + '. ' + esc(t) + '</span>'; }).join(''), 'html']);
      if (rx.spectators) rows.push(['Seyirci iyonlar', rx.spectators]);
    }
    // Teacher review: observation and interpretation are recorded on separate lines.
    if (rx && none) {
      var oc = window.MebiPrediction.outcomes(rx), dT = Math.round(((rx.tempFinal || 0) - (rx.tempInit || 0)) * 10) / 10;
      rows.push(['Gözlem', [oc.gas ? 'gaz var' : 'gaz yok', oc.precipitate ? 'yeni katı var' : 'yeni katı yok', oc.color ? 'renk değişti' : 'renk değişimi yok',
        'ΔT ≈ ' + (dT > 0 ? '+' : dT < 0 ? '−' : '') + Math.abs(dT).toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' °C'].join(' · ')]);
      rows.push(['Yorum', rx.resultNote || 'Bu koşullarda ve gözlem süresinde belirgin kimyasal değişim göstergesi saptanmadı. Bu sonuç tepkimenin hiç gerçekleşmediğini kanıtlamaz.']);
    }
    // Observed and possible stay on separate lines: an equation alone is not evidence of a visible change.
    var possible = rx && none && rx.possibleEq ? '<p class="collection-detail-kicker">Olası dönüşüm · koşula bağlı, gözlenmedi</p>' + equationHTML(rx.possibleEq, 'p') : '';
    return '<div class="collection-detail-body">' +
      (possible ? '<p class="collection-detail-kicker">Gözlenen</p>' : '') +
      (rx && !none && rx.orderNote ? '<p class="collection-detail-callout">' + esc(rx.orderNote) + '</p>' : '') +
      (rows.length ? '<dl class="collection-detail-list is-stacked">' + rows.map(function(r) { return '<dt>' + r[0] + '</dt>' + (r[2] === 'html' ? '<dd>' + r[1] + '</dd>' : r[2] ? equationHTML(r[1], 'dd') : '<dd>' + esc(r[1]) + '</dd>'); }).join('') + '</dl>'
        : (rx && rx.netIonic ? equationHTML(rx.netIonic, 'p') : '<p class="collection-detail-text">Bu koşullarda belirgin bir değişim gözlenmez.</p>')) +
      possible +
    '</div>';
  }
  // Job 5 · A: a wide card over the lab log (a little narrower than the log card): summary | my model.
  function collectionModelHTML(c, index) {
    var rx = collectionReaction(c), cats = collectionCategories(c, rx), none = cats[0] === 'none';
    var nonreaction = c.model && c.model.type === 'nonreaction-inventory';
    var roles = (c.model && c.model.type === 'particle-relationships' && c.eq ? c.eq.split(' · ') : []).map(function(part) {
      var cut = part.indexOf(': ');
      return cut > 0 ? '<dt>' + esc(part.slice(0, cut)) + '</dt><dd>' + esc(part.slice(cut + 2)) + '</dd>' : '';
    }).join('');
    var equation = c.model && (c.model.equationText || (c.model.equation && window.MebiModel.equationText(null, c.model.equation)));
    var saved = c.model && c.model.savedAt ? new Date(c.model.savedAt) : null;
    var date = saved && !isNaN(saved) ? saved.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
    return '<div class="collection-model-backdrop" data-collection-model-backdrop>' +
      '<section class="collection-model-dialog" role="dialog" aria-modal="true" aria-labelledby="collectionModelTitle">' +
        '<header class="collection-model-head">' +
          '<div><span class="collection-detail-num">DENEY #' + String(index + 1).padStart(3, '0') + (date ? ' · ' + date : '') + '</span>' +
          '<h3 class="collection-model-formula" id="collectionModelTitle" tabindex="-1">' + esc(c.r1) + ' + ' + esc(c.r2) + '</h3>' +
          '<span class="collection-type-pill">' + collectionDots(cats) + esc(collectionTypeLabel(c, rx)) + '</span></div>' +
          '<button type="button" class="collection-model-close" data-action="toggleCollectionModel" aria-label="Kartı kapat"><svg class="ikn" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg></button>' +
        '</header>' +
        '<div class="collection-model-body">' +
          '<section class="collection-model-col"><h4>Deneyin özeti</h4>' + collectionSummaryHTML(rx, none) + '</section>' +
          '<section class="collection-model-col is-mine"><h4>' + (nonreaction ? 'Kaydettiğin gerekçe' : 'Benim modelim') + '</h4>' +
            (roles ? '<dl class="collection-model-roles">' + roles + '</dl>' : '<p class="collection-detail-text">' + esc(c.eq || 'Bu kayıtta tanecik modeli saklanmamış.') + '</p>') +
            (equation ? '<h4>Kurduğum denklem</h4><p class="collection-model-eq">' + esc(equation) + '</p>' : '') +
            (date ? '<p class="collection-detail-note">Kaydedildi: ' + date + '</p>' : '') +
          '</section>' +
        '</div>' +
        '<footer class="collection-model-foot">' +
          '<button type="button" class="mebi-btn mebi-btn-secondary mebi-btn-sm" data-action="toggleCollectionModel">Kapat</button>' +
          '<button type="button" class="mebi-btn mebi-btn-primary mebi-btn-sm" data-action="replayCollectionEntry" data-arg="' + index + '"' + (collectionReagentIds(c) ? '' : ' disabled') + '>↻ Deneyi tekrar aç</button>' +
        '</footer>' +
      '</section>' +
    '</div>';
  }
  // Teacher review: the setup this card belongs to (condition, order, date, revisions).
  function collectionSetupHTML(c) {
    var ids = collectionReagentIds(c), label = collectionConditionLabel(c), saved = c.savedAt || (c.model && c.model.savedAt), d = saved ? new Date(saved) : null;
    var rows = [];
    if (label) rows.push(['Koşul', label]);
    if (ids) rows.push(['Aktarım sırası', window.MebiData.getReagent(ids[1]).f + ' → ' + window.MebiData.getReagent(ids[0]).f + ' (1. behere)']);
    if (d && !isNaN(d)) rows.push(['Kayıt', d.toLocaleDateString('tr-TR', { day:'numeric', month:'long' }) + ' ' + d.toLocaleTimeString('tr-TR', { hour:'2-digit', minute:'2-digit' })]);
    if (c.revisions && c.revisions.length) rows.push(['Sürümler', c.revisions.length + ' önceki kayıt saklandı']);
    return rows.length ? '<dl class="collection-setup">' + rows.map(function(r) { return '<dt>' + r[0] + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join('') + '</dl>' : '';
  }
  // Teacher review: two experiments of the same pair side by side.
  function collectionCompareHTML() {
    var pair = S.collectionCompare, a = pair && S.collection[pair[0]], b = pair && S.collection[pair[1]];
    if (!a || !b) return '';
    function col(c, i) {
      var rx = collectionReaction(c), cats = collectionCategories(c, rx), none = cats[0] === 'none';
      var equation = c.model && (c.model.equationText || (c.model.equation && window.MebiModel.equationText(null, c.model.equation)));
      return '<section class="collection-model-col"><h4>DENEY #' + String(i + 1).padStart(3, '0') + (collectionConditionLabel(c) ? ' · ' + esc(collectionConditionLabel(c)) : '') + '</h4>' +
        '<span class="collection-type-pill">' + collectionDots(cats) + esc(collectionTypeLabel(c, rx)) + '</span>' + collectionSetupHTML(c) + collectionSummaryHTML(rx, none) +
        (equation ? '<h4>Kurduğum denklem</h4><p class="collection-model-eq">' + esc(equation) + '</p>' : '') + '</section>';
    }
    return '<div class="collection-model-backdrop" data-collection-model-backdrop>' +
      '<section class="collection-model-dialog is-compare" role="dialog" aria-modal="true" aria-labelledby="collectionCompareTitle">' +
        '<header class="collection-model-head"><div><span class="collection-detail-num">İKİ DENEYİ KARŞILAŞTIR</span>' +
        '<h3 class="collection-model-formula" id="collectionCompareTitle" tabindex="-1">' + esc(a.r1) + ' + ' + esc(a.r2) + '</h3></div>' +
        '<button type="button" class="collection-model-close" data-action="closeCollectionCompare" aria-label="Karşılaştırmayı kapat"><svg class="ikn" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg></button></header>' +
        '<div class="collection-model-body">' + col(a, pair[0]) + col(b, pair[1]) + '</div>' +
        '<footer class="collection-model-foot"><button type="button" class="mebi-btn mebi-btn-secondary mebi-btn-sm" data-action="closeCollectionCompare">Kapat</button></footer>' +
      '</section></div>';
  }
  // "Neden?": the card is not drawn again. The reason slides open under its row while the one that was open
  // slides shut; the pressed button stays where it is and the opened reason is kept inside the visible part.
  function slideReason(btn, key, scroller) {
    var list = btn.closest('ul'), li = btn.closest('li'); if (!list || !li) return false;
    var html = window.MebiObservation.reasonBox(S, key), slow = !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    var time = slow ? 220 : 0, target = btn.getBoundingClientRect().top, box = null;
    function slide(el, opening) {
      var gap = parseFloat(getComputedStyle(el.parentNode).rowGap) || 0, cs = getComputedStyle(el);
      var shut = { height:'0px', paddingTop:'0px', paddingBottom:'0px', marginTop:-gap + 'px', opacity:0 };
      var full = { height:el.offsetHeight + 'px', paddingTop:cs.paddingTop, paddingBottom:cs.paddingBottom, marginTop:cs.marginTop, opacity:1 };
      el.style.boxSizing = 'border-box'; el.style.overflow = 'hidden';
      var a = el.animate(opening ? [shut, full] : [full, shut], { duration:time, easing:'ease-out', fill:opening ? 'none' : 'forwards' });
      a.onfinish = function() { if (opening) { el.style.overflow = ''; } else el.remove(); };
    }
    li.querySelectorAll('.key-why[data-closing]').forEach(function(el) { el.remove(); });
    list.querySelectorAll('.key-why:not([data-closing])').forEach(function(el) {
      el.setAttribute('data-closing', ''); el.setAttribute('aria-hidden', 'true'); el.removeAttribute('id'); el.parentNode.classList.remove('is-why-open');
      if (time) slide(el, false); else el.remove();
    });
    list.querySelectorAll('.key-why-btn').forEach(function(b) {
      var on = b === btn && !!html;
      b.classList.toggle('is-open', on); b.setAttribute('aria-expanded', String(on));
    });
    if (html) {
      if (!btn.classList.contains('is-read')) { btn.classList.add('is-read'); btn.insertAdjacentHTML('afterbegin', '<span class="key-why-read" aria-label="okundu">✓</span>'); }
      li.classList.add('is-why-open'); li.insertAdjacentHTML('beforeend', html);
      box = li.lastElementChild; box.style.animation = 'none';
      if (time) slide(box, true);
      box.focus({ preventScroll:true });
    } else btn.focus({ preventScroll:true });
    var began = performance.now();
    (function follow() {
      if (!btn.isConnected) return;
      if (scroller) {
        scroller.scrollTop += btn.getBoundingClientRect().top - target;
        if (box) {
          var sr = scroller.getBoundingClientRect(), br = box.getBoundingClientRect(), more = Math.min(br.bottom - sr.bottom + 12, br.top - sr.top - 8);
          if (more > 0) { scroller.scrollTop += more; target = btn.getBoundingClientRect().top; }
        }
      }
      if (performance.now() - began < time + 40) requestAnimationFrame(follow);
    })();
    return true;
  }
  // Teacher review (Gerekçeli model geliştirme): the first model, what the student changed after the comparison and why.
  function collectionDevelopmentHTML(c, index) {
    var dev = c.model && c.model.development, mine = c.modelChange || {};
    if (!dev) return '';
    var first = dev.summary.split(' · ').map(function(part) { var cut = part.indexOf(': '); return '<dt>' + esc(part.slice(0, cut)) + '</dt><dd>' + esc(part.slice(cut + 2)) + '</dd>'; }).join('');
    function box(key, label, hint) {
      return '<label class="gelisim-kutu"><span>' + label + '</span><textarea rows="2" maxlength="400" data-model-change="' + index + ':' + key + '" placeholder="' + hint + '">' + esc(mine[key] || '') + '</textarea></label>';
    }
    return '<section class="gelisim"><h4 class="gp-ara-baslik">Modelimi nasıl geliştirdim?</h4>' +
      (dev.changes.length
        ? '<details class="gelisim-ilk"><summary>İlk modelim</summary><dl class="collection-model-roles">' + first + '</dl></details>' +
          '<p class="gelisim-fark"><b>Değişen kartlar</b>' + dev.changes.map(function(t) { return '<span>' + esc(t) + '</span>'; }).join('') + '</p>'
        : '<p class="gelisim-fark"><span>İlk modelin karşılaştırmada uyumlu çıktı; kart değiştirmedin.</span></p>') +
      box('what', 'Karşılaştırmadan sonra modelimde neyi değiştirdim?', 'Değiştirmediysen “Değiştirmedim” yaz.') +
      box('why', 'Neden? Hangi gözlem ya da kanıta dayanıyor?', '… gözledim; bu yüzden …') +
    '</section>';
  }
  // Teacher review: the four criteria are also for the student's self-assessment (0 Eksik · 1 Gelişiyor ·
  // 2 Yeterli). Saved with this card and printed next to the teacher's boxes; no total is shown.
  function collectionSelfHTML(c, index) {
    var R = window.MebiTeacherReport; if (!R || !R.RUBRIC) return '';
    var self = c.selfAssessment || {}, names = ['Eksik', 'Gelişiyor', 'Yeterli'];
    return '<section class="collection-self" aria-labelledby="collectionSelfTitle"><p class="collection-detail-kicker" id="collectionSelfTitle">Öz değerlendirmem</p>' +
      R.RUBRIC.map(function(r) {
        return '<div class="collection-self-row" role="group" aria-label="' + esc(r.name) + '"><span class="collection-self-name">' + esc(r.name) + ' <small>' + esc(r.q) + '</small></span><span class="collection-self-opts">' +
          r.levels.map(function(text, v) {
            var on = self[r.key] === v;
            return '<button type="button" class="collection-self-opt' + (on ? ' is-on' : '') + '" data-action="setSelfAssessment" data-arg="' + index + ':' + r.key + ':' + v + '" aria-pressed="' + on + '"><b>' + v + ' · ' + names[v] + '</b><span>' + esc(text) + '</span></button>';
          }).join('') + '</span></div>';
      }).join('') + '<small class="collection-self-note">Toplam puan gösterilmez. Öz değerlendirmen öğretmen raporunda görünür.</small></section>';
  }
  // Günlük: bir deneyin tek penceresi. Üstte deney ve tek kapatma düğmesi, altında Özet · Modelim · Karşılaştır
  // sekmeleri; sağda her sekmede öz değerlendirme; altta rapor bağlantısı ve "Deneyi tekrar aç".
  function collectionDetailHTML(c, index) {
    var rx = collectionReaction(c), cats = collectionCategories(c, rx), none = cats[0] === 'none';
    var num = String(index + 1).padStart(3, '0'), sibs = collectionSiblings(c);
    var tab = S.collectionView === 'model' || (S.collectionView === 'compare' && sibs.length) ? S.collectionView : 'summary';
    var head = '<header class="gp-bas"><div class="gp-kimlik" data-tur="' + cats[0] + '"><span class="collection-detail-num">DENEY #' + num + ' ·</span>' +
      '<h3 class="collection-detail-formula" id="gpBaslik" tabindex="-1">' + esc(c.r1) + ' + ' + esc(c.r2) + '</h3>' +
      '<span class="collection-type-pill">' + collectionDots(cats) + esc(collectionTypeLabel(c, rx)) + '</span></div>' +
      '<button type="button" class="gp-kapat" data-action="selectCollectionEntry" data-arg="">Kapat</button></header>';
    var sekmeler = [['summary', 'Özet'], ['model', 'Modelim']].concat(sibs.length ? [['compare', 'Karşılaştır']] : []);
    var tabs = '<div class="gp-sekmeler" role="tablist" aria-label="Deney ayrıntısı">' + sekmeler.map(function(t) {
      return '<button type="button" role="tab" class="gp-sekme' + (t[0] === tab ? ' is-on' : '') + '" aria-selected="' + (t[0] === tab) + '" data-action="setCollectionTab" data-arg="' + t[0] + '">' + t[1] + '</button>';
    }).join('') + '</div>';
    var nonreaction = c.model && c.model.type === 'nonreaction-inventory';
    var roles = (c.model && c.model.type === 'particle-relationships' && c.eq ? c.eq.split(' · ') : []).map(function(part) {
      var cut = part.indexOf(': ');
      return cut > 0 ? '<dt>' + esc(part.slice(0, cut)) + '</dt><dd>' + esc(part.slice(cut + 2)) + '</dd>' : '';
    }).join('');
    var equation = c.model && (c.model.equationText || (c.model.equation && window.MebiModel.equationText(null, c.model.equation)));
    function karsilastirSutun(x, i) {
      var r = collectionReaction(x), k = collectionCategories(x, r), eq = x.model && (x.model.equationText || (x.model.equation && window.MebiModel.equationText(null, x.model.equation)));
      return '<section class="gp-sutun"><h4>DENEY #' + String(i + 1).padStart(3, '0') + (collectionConditionLabel(x) ? ' · ' + esc(collectionConditionLabel(x)) : '') + '</h4>' +
        '<span class="collection-type-pill">' + collectionDots(k) + esc(collectionTypeLabel(x, r)) + '</span>' + collectionSetupHTML(x) + collectionSummaryHTML(r, k[0] === 'none') +
        (eq ? '<h4>Kurduğum denklem</h4><p class="collection-model-eq">' + esc(eq) + '</p>' : '') + '</section>';
    }
    var ana;
    if (tab === 'model') {
      ana = '<h4 class="gp-ara-baslik">' + (nonreaction ? 'Kaydettiğin gerekçe' : 'Benim modelim') + '</h4>' +
        (roles ? '<dl class="collection-model-roles">' + roles + '</dl>' : '<p class="collection-detail-text">' + esc(c.eq || 'Bu kayıtta tanecik modeli saklanmamış.') + '</p>') +
        (equation ? '<h4 class="gp-ara-baslik">Kurduğum denklem</h4><p class="collection-model-eq">' + esc(equation) + '</p>' : '') +
        (nonreaction ? '' : collectionDevelopmentHTML(c, index)) +
        '<p class="collection-detail-note">Kaydettiğin anki modelin; deneyi tekrar açarsan yenisi ayrı bir kart olur.</p>';
    } else if (tab === 'compare') {
      var pick = sibs.filter(function(x) { return (x.o.condition || null) !== (c.condition || null); })[0] || sibs[sibs.length - 1];
      var sira = [[c, index], [pick.o, pick.i]].sort(function(x, y) { return x[1] - y[1]; });
      ana = '<div class="gp-iki">' + karsilastirSutun(sira[0][0], sira[0][1]) + karsilastirSutun(sira[1][0], sira[1][1]) + '</div>';
    } else {
      ana = collectionSetupHTML(c) + collectionSummaryHTML(rx, none);
    }
    var printable = window.MebiTeacherReport && window.MebiTeacherReport.available(S.collection)[index].ok;
    return head + tabs +
      '<div class="gp-govde' + (tab === 'compare' ? ' is-genis' : '') + '"><div class="gp-ana" role="tabpanel">' + ana + '</div>' +
      (tab === 'compare' ? '' : '<aside class="gp-yan">' + collectionSelfHTML(c, index) + '</aside>') + '</div>' +
      '<footer class="gp-alt">' +
        (printable ? '<button type="button" class="collection-print" data-action="printCollectionEntry" data-arg="' + index + '">' + reportIcon() + '<span>Bu deneyin raporunu yazdır</span></button>' : '<span></span>') +
        '<button type="button" class="mebi-btn mebi-btn-primary" data-action="replayCollectionEntry" data-arg="' + index + '"' + (collectionReagentIds(c) ? '' : ' disabled') + '>↻ Deneyi tekrar aç</button>' +
      '</footer>';
  }
  function reportIcon() {
    return '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6 14h12v7H6z"/></svg>';
  }
  // Job 8 · G-A: the teacher report from the lab notebook. The student ticks the experiments and
  // writes a name; the report opens in a new tab to print or save as PDF (no server: records are here).
  function reportPickerHTML() {
    var R = window.MebiTeacherReport;
    if (!R) return '';
    var list = R.available(S.collection), any = list.some(function(x) { return x.ok; });
    var button = '<button type="button" class="collection-report-btn" data-action="toggleReportPicker" aria-haspopup="dialog" aria-expanded="' + !!S.reportPicker + '"' + (any ? '' : ' disabled title="Raporda gösterilecek kayıtlı deney yok"') + '>' +
      reportIcon() + '<span>Öğretmen raporu</span></button>';
    if (!S.reportPicker || !any) return button;
    return button + '<div class="collection-report-pop" role="dialog" aria-modal="false" aria-labelledby="reportPickTitle" data-report-pop>' +
      '<h4 id="reportPickTitle">Rapora eklenecek deneyler</h4>' +
      '<p>Her deney ayrı bir A4 sayfa olur. Yazdır penceresinde “PDF olarak kaydet” seçersen dosya olur.</p>' +
      '<div class="collection-report-list">' + list.map(function(x) {
        var c = x.entry;
        return '<label' + (x.ok ? '' : ' class="is-off"') + '><input type="checkbox" data-report-pick="' + x.index + '"' + (x.ok ? ' checked' : ' disabled') + '>' +
          '<span>#' + String(x.index + 1).padStart(3, '0') + ' · ' + esc(c.r1) + ' + ' + esc(c.r2) + (collectionMetaText(c) ? ' <small>' + esc(collectionMetaText(c)) + '</small>' : '') + (x.ok ? '' : ' <small>(gözlem kaydı yok)</small>') + '</span></label>';
      }).join('') + '</div>' +
      '<label class="collection-report-name"><span>Adın soyadın</span><input type="text" id="reportStudentName" maxlength="80" autocomplete="name" value="' + esc(R.savedName()) + '" placeholder="Raporda görünür; boş bırakırsan elle yazılır"></label>' +
      '<p class="collection-report-msg" role="status" id="reportPickMsg"></p>' +
      '<div class="collection-report-actions"><button type="button" class="mebi-btn mebi-btn-secondary mebi-btn-sm" data-action="toggleReportPicker">Vazgeç</button>' +
      '<button type="button" class="mebi-btn mebi-btn-primary mebi-btn-sm" data-action="openTeacherReport">Raporu aç →</button></div>' +
    '</div>';
  }

  // The picker opens below the button when there is room (the stage bar covers the space above
  // a short notebook), otherwise above it; on a small screen it is kept inside the viewport.
  function placeReportPicker() {
    var pop = document.querySelector('[data-report-pop]'), btn = document.querySelector('[data-action="toggleReportPicker"]');
    if (!pop || !btn) return;
    // Out of the notebook card (it scrolls and clips), still inside #app where the clicks are handled.
    var app = document.getElementById('app'); if (pop.parentNode !== app) app.appendChild(pop);
    var m = 8, vw = window.innerWidth, vh = window.innerHeight, bar = document.querySelector('.mebi-top-shell') || document.querySelector('#mebiStageHeader');
    var minTop = Math.max(m, bar ? bar.getBoundingClientRect().bottom + m : m);
    pop.style.maxHeight = (vh - minTop - m) + 'px';
    var r = btn.getBoundingClientRect(), h = pop.offsetHeight, w = pop.offsetWidth;
    var top = r.bottom + 10 + h <= vh - m ? r.bottom + 10 : r.top - 10 - h >= minTop ? r.top - 10 - h : Math.max(minTop, vh - m - h);
    var left = Math.max(m, Math.min(r.left, vw - m - w));
    pop.style.top = top + 'px'; pop.style.left = left + 'px';
  }
  if (window.addEventListener) window.addEventListener('resize', placeReportPicker);

  // Empty notebook: one guided card instead of two "nothing yet" lines. The 36 slots are the
  // discoverable reactions (the same total as the progress counter in the stage bar).
  function collectionEmptyHTML() {
    var slots = '';
    for (var i = 0; i < 36; i++) slots += '<i></i>';
    var legend = Object.keys(COLLECTION_TYPES).map(function(k) {
      return '<span><i style="background:' + COLLECTION_TYPES[k][1] + '"></i>' + COLLECTION_TYPES[k][0] + '</span>';
    }).join('');
    return '<div class="collection-empty collection-empty-guide">' +
      '<div class="collection-discovery" aria-label="Keşfedilen tepkimeler: 0 / 36"><div class="collection-discovery-head"><b>Keşif haritan</b><span>0 / 36</span></div>' +
        '<div class="collection-discovery-grid" aria-hidden="true">' + slots + '</div>' +
        '<div class="collection-discovery-legend">' + legend + '</div></div>' +
      '<div class="collection-empty-cta"><span class="collection-empty-art" aria-hidden="true">' + window.MebiSVG.icon('beakerIc') + '</span>' +
        '<div><b>Sıradaki keşfin seni bekliyor</b><p>Tamamladığın her deney, kaydettiğin modelle birlikte burada saklanır.</p>' +
        '<button type="button" class="mebi-btn mebi-btn-primary mebi-btn-sm" data-action="startNewExperiment">' + window.MebiSVG.icon('beakerIc') + '<span>Yeni deney başlat</span></button></div></div>' +
    '</div>';
  }

  function screenCollection() {
    var total = S.collection.length;
    var currentFilter = S.collectionFilter || 'all';
    var selected = typeof S.collectionSelected === 'number' && S.collection[S.collectionSelected] ? S.collectionSelected : null;
    var filtered = S.collection.filter(function(c) { return currentFilter === 'all' || getCollectionCardCategory(c) === currentFilter; });
    var filters = [['all', 'Tümü']].concat(Object.keys(COLLECTION_TYPES).map(function(k) { return [k, COLLECTION_TYPES[k][0]]; }));
    var filterButtonsHTML = '<div class="collection-filter-bar" role="group" aria-label="Deney türü filtresi">' +
      filters.map(function(f) {
        var on = currentFilter === f[0];
        var count = f[0] === 'all' ? total : S.collection.filter(function(c) { return getCollectionCardCategory(c) === f[0]; }).length;
        return '<button type="button" class="collection-filter-btn' + (on ? ' is-active' : '') + '" data-action="setCollectionFilter" data-arg="' + f[0] + '" aria-pressed="' + on + '">' +
          (f[0] === 'all' ? '' : '<i aria-hidden="true" style="background:' + COLLECTION_TYPES[f[0]][1] + '"></i>') + f[1] + ' <small>' + count + '</small></button>';
      }).join('') + '</div>';

    var gridHTML;
    if (!total) gridHTML = collectionEmptyHTML();
    else if (!filtered.length) gridHTML = '<div class="collection-empty"><p>Bu filtreye uygun kaydedilmiş deney yok.</p></div>';
    else gridHTML = '<div class="collection-grid">' + filtered.map(function(c) {
      var index = S.collection.indexOf(c), rx = collectionReaction(c), cats = collectionCategories(c, rx);
      return '<button type="button" class="collection-card' + (cats[0] === 'none' ? ' is-none' : '') + (index === selected ? ' is-selected' : '') + '" data-tur="' + cats[0] + '" data-action="selectCollectionEntry" data-arg="' + index + '" aria-pressed="' + (index === selected) + '">' +
        '<span class="collection-card-num">' + collectionDots(cats) + '#' + String(index + 1).padStart(3, '0') + '</span>' +
        '<span class="collection-card-formula">' + esc(c.r1) + ' + ' + esc(c.r2) + '</span>' +
        (collectionMetaText(c) ? '<span class="collection-card-meta">' + esc(collectionMetaText(c)) + '</span>' : '') +
        (window.MebiData.sideTypeText(rx) ? '<span class="collection-card-meta is-side">' + esc(window.MebiData.sideTypeText(rx)) + '</span>' : '') +
        '<span class="collection-card-chev" aria-hidden="true"><svg class="ikn" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9.5 6 6 6-6 6"/></svg></span>' +
      '</button>';
    }).join('') + '</div>';

    var resumeStage = null;
    if (S.resumeScreen && S.resumeScreen !== 'menu' && S.resumeScreen !== 'collection') {
      if (S.resumeScreen === 'model') resumeStage = 'model';
      else if (S.resumeScreen === 'card') resumeStage = 'card';
      else if (S.resumeScreen === 'lab') resumeStage = S.resumeLabStep || 'predict';
      else resumeStage = 'pool';
    }
    var criterion = 'Sınıflandırma ölçütü: Her deney, sonundaki ana değişime göre tek bir türde listelenir; ara olay ya da eşlik eden süreç kartta ayrıca yazar. Asit–baz tepkimesi için proton (H⁺) aktarımı ölçütü kullanılır. Sulu çözeltide proton su molekülüne bağlanarak H₃O⁺ (hidronyum) iyonu olarak bulunur; H⁺(suda) bu iyonun kısa gösterimidir. Denklemlerde H₃O⁺ yazılır. Metal iyonunun OH⁻ ile birleşip katı oluşturması çökelmedir. Bir sürecin ayrı bir asit–baz basamağı varsa (ör. NH₃(suda) + H₂O(s) ⇌ NH₄⁺(suda) + OH⁻(suda)) açıklamada ayrıca belirtilir.';

    // Çalışma masası (E adımı): filtre + kartlar görev alanında, ayrıntı yan panelde, düğmeler eylem çubuğunda.
    {
      var back = S.experimentCompleted ? '' : '<button type="button" class="mebi-btn mebi-btn-secondary" data-action="closeCollection">← Geri dön</button>';
      var yeni = S.experimentCompleted ? '<button type="button" class="mebi-btn mebi-btn-primary" data-action="startNewExperiment">' + window.MebiSVG.icon('beakerIc') + '<span>Yeni Bir Deney Yap</span></button>' : '';
      return topbarHTML(true, resumeStage) + window.MebiGunluk.ekranHTML({
        toplam: total,
        secili: selected !== null,
        bilgi: esc(criterion),
        filtreler: filterButtonsHTML,
        liste: gridHTML,
        ayrinti: selected !== null ? collectionDetailHTML(S.collection[selected], selected)
          : '<p class="collection-detail-empty">Ayrıntısını görmek için bir deney seç.</p>',
        katman: '',
        dugmeler: (total ? '<div class="collection-footer-actions">' + reportPickerHTML() +
            '<button type="button" class="collection-reset" data-action="clearCollection">' + window.MebiSVG.icon('reset') + '<span>Günlüğü sıfırla</span></button></div>' : '') +
          back + yeni
      });
    }
  }

  /* ----------------- 4. SÜRÜKLE VE BIRAK MOTORU (DRAG & DROP) ----------------- */
  function wireDragAndDrop() {
    if (window.LabScene && window.LabScene.available) return;
    var dragEl = document.getElementById('dragBeaker');
    var mainVessel = document.getElementById('mainVessel');
    var bench = document.getElementById('labBenchContainer');
    if (!dragEl || !mainVessel || !bench || S.labStep !== 'ready') return;

    var isDragging = false;
    var startX = 0, startY = 0;

    function getCoords(e) {
      if (e.touches && e.touches.length > 0) {
        return { x: e.touches[0].clientX, y: e.touches[0].clientY };
      }
      return { x: e.clientX, y: e.clientY };
    }

    function onPointerDown(e) {
      if (!window.MebiExperiment.get(S).safetyAccepted) { dispatch('requestManualPour'); return; }
      if (e.target && e.target.closest && e.target.closest('.beaker-side-pour-btn')) {
        return;
      }
      isDragging = true;
      dragEl.classList.add('dragging');
      var coords = getCoords(e);
      startX = coords.x;
      startY = coords.y;
      try { dragEl.setPointerCapture(e.pointerId); } catch (err) {}
      if (window.MebiAudio) window.MebiAudio.playClick();
      e.preventDefault();
    }

    function onPointerMove(e) {
      if (!isDragging) return;
      var coords = getCoords(e);
      var dx = coords.x - startX;
      var dy = coords.y - startY;
      dragEl.style.transform = 'translate(' + dx + 'px, ' + dy + 'px) scale(1.05)';
    }

    function onPointerUp(e) {
      if (!isDragging) return;
      isDragging = false;
      dragEl.classList.remove('dragging');

      var dragRect = dragEl.getBoundingClientRect();
      var mainRect = mainVessel.getBoundingClientRect();
      var dragCenter = { x: dragRect.left + dragRect.width / 2, y: dragRect.top + dragRect.height / 2 };
      var pad = 50;

      var isOverMain = (
        dragCenter.x >= mainRect.left - pad &&
        dragCenter.x <= mainRect.right + pad &&
        dragCenter.y >= mainRect.top - pad &&
        dragCenter.y <= mainRect.bottom + pad
      );

      if (isOverMain) {
        dispatch('triggerPour');
      } else {
        dragEl.style.transform = '';
      }
    }

    dragEl.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
  }

  /* ----------------- 5. EYLEMLER VE YÖNLENDİRİCİ (ACTIONS & ROUTER) ----------------- */
  var actions = {
    // Telefonda Ölçüm alanı dar bir raydır; bu düğme onu açar/kapatır (css/30-asamalar/deney.css).
    toggleOlcumAlani: function() {
      S.olcumAcik = !S.olcumAcik;
      document.body.dataset.olcumAcik = String(S.olcumAcik);
      document.documentElement.toggleAttribute('data-sol-acik', !!S.olcumAcik);
      document.querySelectorAll('.olcum-ac').forEach(function(b) { b.setAttribute('aria-expanded', String(S.olcumAcik)); b.setAttribute('aria-label', S.olcumAcik ? 'Ölçüm alanını daralt' : 'Ölçüm alanını genişlet'); });
      // Masaüstünde alan sahnenin üstüne kısa süreliğine açılır: beherler yerinden oynamaz.
      if (document.documentElement.getAttribute('data-ekran') !== 'masa' && window.LabScene && window.LabScene.refreshLayout) window.LabScene.refreshLayout();
    },
    // Yatay telefonda Deney: sağdaki dar şerit adım panelini sahnenin üstünde açar / kapatır (js/asamalar/deney.js).
    toggleDeneyYan: function() {
      var D = window.MebiDeney; if (!D) return;
      S.deneyYan = !D.yanAcik(S); S.deneyYanAdim = D.adimAnahtari(S);
      render(false);
      if (window.LabScene && window.LabScene.refreshLayout) window.LabScene.refreshLayout();
      var odak = document.querySelector(S.deneyYan ? '#masaYan .masa-yan-ic button, #masaYan .masa-yan-ic input' : '.deney-yan-serit'); if (odak) odak.focus({ preventScroll: true });
    },
    // Dikey telefonda Deney: Ölçüm / adım sayfası tutamakla aşağı iner ya da yarıya kadar açılır.
    toggleDeneySayfa: function() {
      var D = window.MebiDeney; if (!D) return;
      S.deneySayfa = !D.sayfaAcik(S); S.deneySayfaAdim = D.adimAnahtari(S);
      render(false);
      if (window.LabScene && window.LabScene.refreshLayout) window.LabScene.refreshLayout();
      var tut = document.querySelector('.deney-sayfa-tutamak'); if (tut) tut.focus({ preventScroll: true });
    },
    // Dikey telefonda Deney: sahnenin altındaki Ölçüm / adım paneli sekmesi (js/asamalar/deney.js).
    setDeneySekme: function(arg) {
      S.deneySekme = arg === 'olcum' ? 'olcum' : 'panel'; S.deneySekmeAdim = S.labStep;
      if (window.MebiDeney && !window.MebiDeney.sayfaAcik(S)) { S.deneySayfa = true; S.deneySayfaAdim = window.MebiDeney.adimAnahtari(S); render(false); if (window.LabScene && window.LabScene.refreshLayout) window.LabScene.refreshLayout(); }
      var masa = document.querySelector('.masa[data-asama="deney"]');
      if (masa) masa.setAttribute('data-sekme', S.deneySekme);
      document.querySelectorAll('[data-action="setDeneySekme"]').forEach(function(b) { b.setAttribute('aria-selected', String(b.getAttribute('data-arg') === S.deneySekme)); });
    },
    toggleStageHeader: function() {
      if (!mobileHeaderDevice()) { S.headerCollapsed = false; return; }
      S.headerCollapsed = !S.headerCollapsed;
      S.labSettingsOpen = false;
      var settings = document.getElementById('labSettingsPanel');
      if (settings) settings.hidden = true;
      var settingsTrigger = document.querySelector('.lab-settings-trigger');
      if (settingsTrigger) settingsTrigger.setAttribute('aria-expanded','false');
      fitStageHeader();
      var toggle = document.querySelector(S.headerCollapsed ? '#mebiHeaderRecall' : '.mebi-stage-toggle');
      if (toggle) toggle.focus({preventScroll:true});
    },
    closeStageReview: function() { S.stageReview = null; render(false); },
    navigateStage: function(value) {
      var target = Number(value);
      if (!isFinite(target) || target % 1 || target < 0 || target > availableStageIndex() || stageNavigationBusy()) return;
      S.stageReview = null;
      if (target === 0 && S.screen !== 'pool') S.stageReview = 'pool';
      else if (target === 1 && window.MebiPrediction.started(S)) S.stageReview = 'predict';
      else if (target === 1) { S.screen = 'lab'; S.labStep = S.predictionRecord ? 'predictionSaved' : 'predict'; }
      else if (target === 2) { S.particleInspection = null; S.explanationReview = null; S.screen = 'lab'; }
      else if (target === 3) { S.particleInspection=null;S.explanationReview=null;S.screen='card'; }
      else if (target === 4) { actions.toModel(); return; }
      render(false);
    },
    cancelExperimentSafety: function() {
      var e = window.MebiExperiment.get(S); if (S.screen !== 'lab' || !e.safetyOpen) return; e.safetyOpen = false; e.pending = null;
      window.MebiExperiment.syncSafetyDOM(S);
      var button = document.querySelector('[data-action="triggerPour"]'); if (button) button.focus({preventScroll:true});
    },
    toggleReagentPanel: function() {
      S.reagentPanelCollapsed = !S.reagentPanelCollapsed;
      render(false);
    },
    goMenu: function() {
      if (window.MebiAudio) window.MebiAudio.playClick();
      S.screen = 'menu';
      S.resumeScreen = null;
      S.resumeLabStep = null;
      S.experimentCompleted = false;
      S.showCompletionModal = false;
      S.labView = 'desk';
      if (window.LabScene && typeof window.LabScene.setView === 'function') {
        window.LabScene.setView('desk');
      }
      render();
    },
    goHome: function() {
      // The header home button keeps the experiment, so the entrance can offer to resume it.
      if (window.MebiAudio) window.MebiAudio.playClick();
      if (S.screen === 'menu') return;
      ++fillToken; S.isFilling = false;
      if (S.screen === 'lab' || S.screen === 'card' || S.screen === 'model' || S.screen === 'pool') {
        S.resumeScreen = S.particleInspection ? S.particleInspection.returnScreen : S.explanationReview ? 'card' : S.screen;
        S.resumeLabStep = S.labStep;
      }
      S.stageReview = null;
      S.particleInspection = null;
      S.explanationReview = null;
      S.showCompletionModal = false;
      S.screen = 'menu';
      S.labView = 'desk';
      if (window.LabScene && typeof window.LabScene.setView === 'function') window.LabScene.setView('desk');
      render();
    },
    goPool: function(arg) {
      ++fillToken; S.isFilling = false;
      S.searchQuery = '';
      S.categoryFilter = 'all';
      if (window.MebiAudio) window.MebiAudio.playClick();
      S.reagentPanelCollapsed = false;
      S.screen = 'pool';
      S.selectedSlot1 = null;
      S.selectedSlot2 = null;
      S.activeReaction = null;
      S.poured = false;
      S.labStep = 'predict';
      window.MebiPrediction.reset(S);
      window.MebiExperiment.reset(S, false);
      window.MebiObservation.reset(S);
      S.resumeScreen = null;
      S.resumeLabStep = null;
      // The entrance already shows the bench, so the selection screen keeps the desk view.
      var viewMode = 'desk';
      S.labView = viewMode;
      if (window.LabScene && typeof window.LabScene.setView === 'function') {
        window.LabScene.setView(viewMode);
      }
      render();
    },
    changeReactants: function() {
      ++fillToken; S.isFilling = false;
      S.searchQuery = '';
      S.categoryFilter = 'all';
      if (window.MebiAudio) window.MebiAudio.playClick();
      S.reagentPanelCollapsed = false;
      S.screen = 'pool';
      S.selectedSlot1 = null;
      S.selectedSlot2 = null;
      S.activeReaction = null;
      S.poured = false;
      S.labStep = 'predict';
      window.MebiPrediction.reset(S);
      window.MebiExperiment.reset(S, false);
      window.MebiObservation.reset(S);
      S.resumeScreen = null;
      S.resumeLabStep = null;
      S.labView = 'desk';
      if (window.LabScene && typeof window.LabScene.setView === 'function') {
        window.LabScene.setView('desk');
      }
      render();
    },
    closeCollection: function() {
      if (window.MebiAudio) window.MebiAudio.playClick();
      actions.resumeExperiment();
    },
    goCollection: function() {
      if (window.MebiAudio) window.MebiAudio.playClick();
      if (S.screen === 'collection') {
        actions.resumeExperiment();
        return;
      }
      if (S.screen !== 'collection') {
        if (S.screen === 'lab' || S.screen === 'card' || S.screen === 'model' || S.screen === 'pool') {
          S.resumeScreen = S.particleInspection ? S.particleInspection.returnScreen : S.explanationReview ? 'card' : S.screen;
          S.resumeLabStep = S.labStep;
        } else {
          S.resumeScreen = null;
          S.resumeLabStep = null;
        }
      }
      S.stageReview = null;
      S.particleInspection = null;
      S.explanationReview = null;
      S.collectionSelected = null;
      S.collectionView = 'summary'; S.reportPicker = false;
      S.screen = 'collection';
      render();
    },
    viewCollectionItem: function(pair) {
      if (window.MebiAudio) window.MebiAudio.playClick();
      if (!pair) return;
      var parts = pair.split('|');
      if (parts.length < 2) return;
      var r1 = parts[0], r2 = parts[1];
      var reagents = window.MebiData ? window.MebiData.REAGENTS : [];
      var item1 = reagents.find(function(r) { return r.id === r1 || r.f === r1; });
      var item2 = reagents.find(function(r) { return r.id === r2 || r.f === r2; });
      if (!item1 || !item2) return;
      // A collected card shows the condition (and pouring order) it was carried out under.
      var saved = (S.collection || []).find(function(c) { return c.pair === [item1.id, item2.id].sort().join('|'); });
      if (saved && saved.first === item2.id) { var tmp = item1; item1 = item2; item2 = tmp; }
      var rx = window.MebiData.getReaction(item1.id, item2.id, saved && saved.condition);
      if (!rx) return;
      S.selectedSlot1 = item1.id;
      S.selectedSlot2 = item2.id;
      S.activeReaction = rx;
      S.stageReview = null;
      S.particleInspection = null;
      S.explanationReview = null;
      S.screen = 'card';
      render();
    },
    resumeExperiment: function() {
      if (window.MebiAudio) window.MebiAudio.playClick();
      var target = S.resumeScreen || ((S.selectedSlot1 && S.selectedSlot2) ? (S.labStep ? 'lab' : 'pool') : 'pool');
      if (target === 'collection' || target === 'menu') {
        target = (S.selectedSlot1 && S.selectedSlot2) ? (S.labStep ? 'lab' : 'pool') : 'pool';
      }
      S.screen = target;
      if (S.screen === 'lab') {
        if (S.resumeLabStep === 'pouring' || S.resumeLabStep === 'reacting') {
          S.labStep = S.poured ? 'observed' : 'ready';
        } else if (S.resumeLabStep) {
          S.labStep = S.resumeLabStep;
        } else {
          S.labStep = 'predict';
        }
      }
      render();
    },
    // Uygulama ve Laboratuvar Rehberi (Yönerge standartlarına uyarlandı)
    openGuideDrawer: function() {
      if (S.labSettingsOpen) { S.labSettingsOpen = false; render(false); }
      if (window.MebiUI && window.MebiUI.openWelcomeModal) {
        window.MebiUI.openWelcomeModal();
        return;
      }
      var guideContent = '<div style="display:flex;flex-direction:column;gap:16px;line-height:1.65;font-size:14px;">' +
        '<div><b>1. Tepken Bölmesi:</b> Deney masasında incelemek istediğin iki kimyasal maddeyi seçerek 1. ve 2. tepken bölmesine yerleştir.</div>' +
        '<div><b>2. Tahmin Basamağı:</b> Maddeler karıştırılmadan önce bir kimyasal tepkimenin gerçekleşip gerçekleşmeyeceğini tahmin et. Gaz çıkışı, yeni bir katının/çökeleğin oluşması, renk değişimi veya sıcaklık değişimi gibi gözlenebilir belirtilerin ortaya çıkıp çıkmayacağını öngör.</div>' +
        '<div><b>3. Beher İçeriğini Aktarma:</b> Maddeleri karıştırmak için alttaki "Beheri Dök" butonuna tıkla.</div>' +
        '<div><b>4. Taneciklerle Açıkla:</b> Gözlem kanıtlarını seç, taneciklerin rollerini ilişkilendir ve açıklamanı yaz. üç boyutlu (3B) beherleri inceleyip aynı karta dönerek açıklamanı geliştir.</div>' +
      '</div>';
      window.MebiUI.openDrawer('Uygulama ve Laboratuvar Rehberi', guideContent);
    },
    toggleFullscreen: function() {
      if (window.MebiAudio) window.MebiAudio.playClick();
      var isFs = !!(document.fullscreenElement || document.webkitFullscreenElement || document.mozFullScreenElement || document.msFullscreenElement);
      if (!isFs) {
        var docEl = document.documentElement;
        var rfs = docEl.requestFullscreen || docEl.webkitRequestFullscreen || docEl.mozRequestFullScreen || docEl.msRequestFullscreen;
        if (rfs) {
          rfs.call(docEl).catch(function(e) {
            console.warn('Tam ekran modu başlatılamadı:', e);
          });
        }
      } else {
        var efs = document.exitFullscreen || document.webkitExitFullscreen || document.mozCancelFullScreen || document.msExitFullscreen;
        if (efs) {
          efs.call(document).catch(function(e) {
            console.warn('Tam ekrandan çıkılamadı:', e);
          });
        }
      }
    },
    toggleTheme: function() {
      window.MebiUI.toggleTheme();
      render(false);
    },
    // The renderer is chosen while the page loads (js/lab-scene.js), so the change needs a reload.
    toggleSimpleLab: function() {
      if (window.MebiAudio) window.MebiAudio.playClick();
      if (window.LabScene && window.LabScene.flat && !simpleLabSaved()) {
        window.showMebiToast('info', 'Bu cihazda 3B açılamıyor', 'Laboratuvar bu yüzden zaten iki boyutlu gösteriliyor.'); return;
      }
      if (S.selectedSlot1 || S.selectedSlot2 || S.activeReaction) { S.simpleLabAsk = !S.simpleLabAsk; render(false); return; }
      actions.applySimpleLab();
    },
    cancelSimpleLab: function() { S.simpleLabAsk = false; render(false); },
    applySimpleLab: function() {
      try {
        if (S.selectedSlot1 || S.selectedSlot2 || S.activeReaction) keepExperimentForReload();
        localStorage.setItem('mebi-simple-lab', simpleLabSaved() ? 'false' : 'true');
      } catch (e) {
        try { sessionStorage.removeItem(RESUME_KEY); } catch (e2) {}
        window.showMebiToast('warning', 'Ayar kaydedilemedi', 'Tarayıcın bu sitede kayıt tutmaya izin vermiyor.'); return;
      }
      window.location.reload();
    },
    toggleLabSettings: function() {
      S.simpleLabAsk = false;
      var triggers = document.querySelectorAll('.lab-settings-trigger');
      triggers.forEach(function(btn) { btn.classList.remove('gear-attention-highlight'); });
      S.labSettingsOpen = !S.labSettingsOpen;
      render(false);
    },
    closeLabSettings: function() {
      S.simpleLabAsk = false;
      S.labSettingsOpen = false;
      render(false);
    },
    setLabView: function(view) {
      if (['desk', 'closeup', 'wide'].indexOf(view) < 0) return;
      S.labView = view;
      if (window.LabScene && window.LabScene.setView) window.LabScene.setView(view);
      render(false);
    },
    // Virtual condition of ratio-dependent pairs (stoichiometry.js conditions). It changes the
    // amounts, the 3D effects, the card texts, the answer key and the temperature together, and
    // is chosen in the Seç step, before the prediction (teacher review).
    setSelectionCondition: function(id) {
      if (S.screen !== 'pool' || !S.selectedSlot1 || !S.selectedSlot2) return;
      if (!window.MebiData.setReactionCondition(S.selectedSlot1, S.selectedSlot2, id)) return;
      if (window.MebiAudio) window.MebiAudio.playClick();
      render(false);
    },
    // Teacher review: a new condition is a new experiment. Back to Seç with the same pair; the
    // saved prediction stays in the record list and a new prediction is asked for.
    changeCondition: function() {
      if (S.screen !== 'lab' || !window.MebiExperiment.conditionEditable(S)) return;
      S.keptPrediction = S.predictionRecord;
      S.screen = 'pool'; S.activeReaction = null; S.poured = false; S.labStep = 'predict';
      window.MebiPrediction.reset(S); window.MebiExperiment.reset(S, false); window.MebiObservation.reset(S);
      S.conditionNotice = 'Önceki tahminin saklandı. Yeni koşul için yeni bir tahmin yapacaksın.';
      S.reagentPanelCollapsed = false;
      render();
    },
    toggleAudio: function() {
      var isAudio = window.MebiAudio.isEnabled();
      window.MebiAudio.setEnabled(!isAudio);
      if (!isAudio) window.MebiAudio.playClick();
      // No toast: the switch in the settings card shows the new state.
      render(false);
    },
    setFilter: function(cat) {
      S.categoryFilter = cat;
      if (window.MebiAudio) window.MebiAudio.playClick();
      render(false);
    },
    clickReagent: function(id) {
      if (S.screen !== 'pool' || !window.MebiData.getReagent(id)) return;
      if (id !== S.selectedSlot1 && id !== S.selectedSlot2 && savedPairExists(S.selectedSlot1 || S.selectedSlot2, id)) {
        S.pendingRepeatPair = {first:S.selectedSlot1, second:S.selectedSlot2, candidate:id};
        render(false);
        return;
      }
      selectReagent(id);
    },
    cancelRepeatPair: function() {
      var pending = S.pendingRepeatPair;
      if (!pending) return;
      S.pendingRepeatPair = null;
      render(false);
      focusReagent(pending.candidate);
    },
    confirmRepeatPair: function() {
      var pending = S.pendingRepeatPair;
      if (!pending) return;
      S.pendingRepeatPair = null;
      if (S.screen === 'pool' && S.selectedSlot1 === pending.first && S.selectedSlot2 === pending.second) selectReagent(pending.candidate);
      else render(false);
      focusReagent(pending.candidate);
    },
    openSafetyNotice: function() {
      if (S.screen !== 'pool' || !window.MebiData.safetyNotice(S.selectedSlot1, S.selectedSlot2)) return;
      S.safetyNoticeOpen = true;
      render(false);
    },
    closeSafetyNotice: function() {
      if (!S.safetyNoticeOpen) return;
      S.safetyNoticeOpen = false;
      if (!S.safetyNoticeSeen) S.safetyNoticeSeen = {};
      if (S.selectedSlot1 && S.selectedSlot2) S.safetyNoticeSeen[safetyPairKey()] = true;
      render(false);
      var chip = Array.prototype.find.call(document.querySelectorAll('.gallery-safety-chip'), function(c) { return c.getClientRects().length > 0; });
      if (chip) chip.focus({ preventScroll: true });
      secimPaneliniAc();
    },
    clearSlot: function(num) {
      if (S.screen !== 'pool') return;
      if (window.MebiAudio) window.MebiAudio.playClick();
      if (num === '1') S.selectedSlot1 = null;
      if (num === '2') S.selectedSlot2 = null;
      S.reagentPanelCollapsed = false;
      finishSelection();
    },
    resetPool: function() {
      if (S.screen !== 'pool') return;
      if (window.MebiAudio) window.MebiAudio.playClick();
      S.selectedSlot1 = null;
      S.selectedSlot2 = null;
      S.searchQuery = '';
      S.categoryFilter = 'all';
      S.reagentPanelCollapsed = false;
      finishSelection();
    },
    resetExperiment: function() {
      function doReset() {
        ++fillToken; S.isFilling = false;
        if (window.MebiAudio) window.MebiAudio.playClick();
        S.collection = [];
        saveCollectionToStorage();
        S.selectedSlot1 = null;
        S.selectedSlot2 = null;
        S.activeReaction = null;
        window.MebiPrediction.reset(S);
        window.MebiExperiment.reset(S, false);
        window.MebiObservation.reset(S);
        S.labStep = 'predict';
        clearSavedRecords();
        S.resumeScreen = null;
        S.resumeLabStep = null;
        S.screen = 'menu';
        render();
        if (window.MebiUI && window.MebiUI.showToast) {
          window.MebiUI.showToast('İlerleme ve keşif kartları başarıyla sıfırlandı.', 'info');
        }
      }
      if (window.MebiUI && window.MebiUI.openResetModal) {
        window.MebiUI.openResetModal(S.collection.length, doReset);
      } else {
        var approved = typeof window.confirm === 'function' && window.confirm('Bu işlem, bu tarayıcıda kayıtlı deneylerinizi ve mevcut ilerlemenizi siler. Devam etmek istiyor musunuz?');
        if (approved) doReset();
      }
    },
    startExperiment: function() {
      if (S.screen !== 'pool' || !S.selectedSlot1 || !S.selectedSlot2 || S.isFilling) return;
      if (window.MebiAudio) window.MebiAudio.playClick();
      enterPredictionScreen();
      render();
    },
    setPredictionChoice: function(value) {
      if (window.MebiPrediction.setChoice(S, value)) render(false);
    },
    togglePredictionNone: function() {
      if (window.MebiPrediction.toggleNone(S)) render(false);
    },
    savePrediction: function() {
      window.MebiPrediction.save(S);
      render(false);
    },
    redoPrediction: function() {
      if (window.MebiPrediction.edit(S)) render(false);
    },
    beginExperiment: function(arg, btn) {
      if (S.beginExperimentTimer) return;
      if (S.labStep !== 'predictionSaved') {
        var ok = window.MebiPrediction.save(S);
        if (!ok) { render(false); return; }
      }

      function executeBegin() {
        if (!window.MebiPrediction.begin(S)) return;
        HISTORY.length = 0;
        window.MebiExperiment.reset(S, false);
        window.MebiObservation.reset(S);
        S.labView = 'desk';
        if (window.LabScene && window.LabScene.setView) window.LabScene.setView('desk');
        if (window.MebiAudio) window.MebiAudio.playClick();
        render();
      }

      animateSave(btn, executeBegin);
    },
    requestManualPour: function() {
      if (!window.MebiPrediction.started(S)) return;
      window.MebiExperiment.request(S, 'manual');
      window.MebiExperiment.syncSafetyDOM(S);
    },
    toggleSafetyCheck: function(arg) {
      if (window.MebiExperiment.toggleSafetyItem(S, arg)) {
        if (window.MebiAudio) window.MebiAudio.playClick();
        window.MebiExperiment.syncSafetyDOM(S);
      }
    },
    toggleAllSafetyChecks: function() {
      if (window.MebiExperiment.toggleAllSafetyItems(S)) {
        if (window.MebiAudio) window.MebiAudio.playClick();
        window.MebiExperiment.syncSafetyDOM(S);
      }
    },
    acceptExperimentSafety: function() {
      if (!window.MebiExperiment.allSafetyChecked(S)) return;
      if (window.MebiAudio) window.MebiAudio.playClick();
      var pending = window.MebiExperiment.accept(S);
      window.MebiExperiment.syncSafetyDOM(S);
      if (pending === 'auto') actions.triggerPour();
    },
    restartExperiment: function() {
      if (S.screen !== 'lab' || !window.MebiPrediction.started(S)) return;
      window.MebiExperiment.reset(S, true);
      window.MebiObservation.reset(S);
      S.labStep = 'ready'; S.poured = false;
      S.currentTemp = S.activeReaction.tempInit;
      render(false);
    },
    triggerPour: function() {
      if (!window.MebiPrediction.started(S)) return;
      if (!window.MebiExperiment.request(S, 'auto')) { window.MebiExperiment.syncSafetyDOM(S); return; }
      if (!window.MebiExperiment.startAuto(S)) return;
      S.labStep = 'pouring'; S.poured = false;
      if (window.MebiAudio) window.MebiAudio.playPour();
      render(false);
      // The button remains usable if WebGL is unavailable.
      if (!window.LabScene || !window.LabScene.available || !window.LabScene.handlesTransfer) {
        var run = S.experiment.run;
        var timer = setInterval(function() {
          if (!S.experiment || S.experiment.run !== run || S.screen !== 'lab' || S.experiment.mode !== 'auto') { clearInterval(timer); return; }
          var done = window.MebiExperiment.advance(S, 0.05, window.matchMedia('(prefers-reduced-motion: reduce)').matches);
          window.MebiExperiment.paint(S);
          if (done) { clearInterval(timer); actions.finishPour(); }
        }, 50);
      }
    },
    finishPour: function() {
      if (S.screen !== 'lab' || !S.experiment || S.experiment.transfer < 1 || (S.labStep !== 'ready' && S.labStep !== 'pouring')) return;
      var reactionAtStart = S.activeReaction;
      var experimentRun = S.experiment.run;
      S.poured = true;
      S.labStep = 'reacting';
      var rx = S.activeReaction;
      // The fizz sound represents gas bubbles, so a temperature change alone does not trigger it.
      // With the 3D scene the fizz loop follows the gas rate (lab-scene.js); this one-shot is the fallback.
      if (window.MebiAudio && rx.obs.indexOf('gas') > -1 && !(window.LabScene && window.LabScene.available)) {
        window.MebiAudio.playFizz();
      }

      var targetTemp = rx.tempFinal;
      // The 3D pour may already have moved the thermometer to the final reading.
      var startTemp = S.currentTemp;
      var tempStep = (targetTemp - startTemp) / 10;
      var count = 0;
      var tempInterval = setInterval(function() {
        if (S.activeReaction !== reactionAtStart || !S.experiment || S.experiment.run !== experimentRun || (S.labStep !== 'reacting' && S.labStep !== 'observed')) {
          clearInterval(tempInterval);
          return;
        }
        count++;
        S.currentTemp = count < 10 ? startTemp + tempStep * count : targetTemp;
        var digitalValEl = document.getElementById('digitalTempValue');
        var thermoHeadEl = document.getElementById('digitalThermoHead');
        var sensorEl = document.getElementById('sensorTempDisplay');
        var textEl = document.getElementById('thermoText');

        if (digitalValEl) {
          digitalValEl.textContent = S.currentTemp.toFixed(1).replace('.', ',');
        } else if (textEl) {
          textEl.innerHTML = window.MebiSVG.icon('temp') + '<span>' + S.currentTemp.toFixed(1).replace('.', ',') + ' °C</span>';
        }
        if (window.LabScene) window.LabScene.setTemperature(S.currentTemp);

        if (thermoHeadEl && window.MebiData.showsHeating(rx)) {
          thermoHeadEl.classList.add('is-heating');
        }

        if (sensorEl) {
          var curD = Math.round((S.currentTemp - rx.tempInit) * 10) / 10;
          var curSign = (curD > 0 ? '+' : '') + curD.toFixed(1).replace('.', ',');
          sensorEl.innerHTML = window.MebiSVG.icon('temp') + '<span>' + S.currentTemp.toFixed(1).replace('.', ',') + ' °C</span><span style="font-size:12px;opacity:0.9;margin-left:4px;">(ΔT: ' + curSign + ' °C)</span>';
        }

        if (count >= 10) clearInterval(tempInterval);
        window.MebiExperiment.paint(S);
      }, 100);

      render(false);

      setTimeout(function() {
        if (S.activeReaction !== reactionAtStart || !S.experiment || S.experiment.run !== experimentRun || S.labStep !== 'reacting') return;
        S.labStep = 'observed';
        // Job 4: the bench (and its thermometer) stays in view until the final reading is saved.
        window.MebiObservation.get(S).labVisible = !!window.MebiExperiment.needsFinalReading(S);
        S.benchAttention = true;
        render();
      }, 4200);
    },
    showObservationDesk: function() {
      if (window.MebiObservation.showLab(S, true)) render(false);
    },
    // Saving leads to "Tahminim ve Gözlemim" first (teacher review: the scientific observation is shown
    // after the record is saved and before the explanation); its footer then goes on to the explanation.
    saveObservationAndProceed: function(arg, btn) {
      actions.setObservationTab('compare', btn || document.getElementById('saveAndProceedButton'));
    },
    openPredictionDialog: function() {
      // Açıkla masada: pencere değil, görev alanında sayfa (js/asamalar/acikla.js tahminHTML).
      if (S.screen === 'card' && window.MebiAcikla) {
        S.tahminSayfa = true;
        render(false);
        var tt = document.getElementById('predictionReviewTitle');
        if (tt) tt.focus({ preventScroll:true });
        return;
      }
      var dlg = document.getElementById('explanationPredictionDialog');
      if (dlg && typeof dlg.showModal === 'function') {
        if (dlg.open) return;
        dlg.style.pointerEvents = '';
        dlg.showModal();
        if (!dlg.dataset.motionWired) {
          dlg.dataset.motionWired = '1';
          // Escape folds the card up too, instead of closing it at once.
          dlg.addEventListener('cancel', function(event) { event.preventDefault(); actions.closePredictionDialog(); });
        }
        if (window.MebiCardMotion) window.MebiCardMotion.slideIn(dlg);
      }
    },
    closePredictionDialog: function() {
      if (S.tahminSayfa) {
        S.tahminSayfa = false;
        S.reasonsReview = false;
        render(false);
        var back = document.querySelector('.explanation-prediction-trigger') || document.getElementById('toModelButton');
        if (back) back.focus({ preventScroll:true });
        return;
      }
      var dlg = document.getElementById('explanationPredictionDialog');
      if (dlg && typeof dlg.close === 'function' && dlg.open && !dlg.dataset.leaving) {
        dlg.dataset.leaving = '1';
        var shut = function() {
          delete dlg.dataset.leaving;
          dlg.getAnimations().forEach(function(a) { a.cancel(); });
          dlg.style.pointerEvents = '';
          if (dlg.open) dlg.close();
          // After the reasons view the dialog goes back to "Tahminim ve Gözlemim" (reasons stay open).
          if (S.reasonsReview) { S.reasonsReview = false; render(false); }
        };
        if (window.MebiCardMotion) window.MebiCardMotion.slideOut(dlg, shut); else shut();
      }
    },
    submitTemperatureReading: function(arg) {
      var parts = String(arg || '').split(':'), which = parts.shift(), E = window.MebiExperiment;
      var ok = E.submitReading(S, which, parts.join(':'));
      if (ok && window.LabScene && window.LabScene.okumaOdagi) window.LabScene.okumaOdagi(false);
      render(false);
      var next = ok ? (which === 'initial' ? document.querySelector('[data-action="triggerPour"]') : (document.querySelector('#observationPanel [data-observation-control]') || document.querySelector('#benchDock [data-action="openObservationCard"]'))) : document.getElementById('tempRead-' + which);
      if (next) next.focus({ preventScroll:true });
    },
    openObservationCard: function() {
      // Job 4: the final temperature is read at the bench first.
      if (window.MebiExperiment.needsFinalReading(S) && window.MebiExperiment.reading(S).initial) {
        window.MebiObservation.showLab(S, true); render(false);
        var input = document.getElementById('tempRead-final'); if (input) input.focus({ preventScroll:true });
        return;
      }
      S.benchAttention = false;
      // After the final reading the card is not drawn yet: draw it first, then open it.
      var drawn = !!document.querySelector('#app #observationCard');
      if (!drawn) { window.MebiObservation.showLab(S, false); render(false); }
      if (window.MebiFloatingCards && window.MebiFloatingCards.expand) window.MebiFloatingCards.expand(S);
      var card = document.querySelector('#app .observation-card');
      if (card) card.classList.remove('is-attention-pulse');
      if (drawn) { window.MebiObservation.showLab(S, false); render(false); }
    },
    setObservationChoice: function(value) {
      if (window.MebiObservation.setChoice(S, value)) render(false);
    },
    saveObservation: function() {
      var saved = window.MebiObservation.save(S);
      render(false);
      if (saved) {
        var dock = document.getElementById('benchDock');
        var tab = document.getElementById('compareObservationButton');
        if (dock) dock.scrollTop = 0;
        var panel = document.getElementById('observationPanel');
        if (panel) panel.scrollTop = 0;
        if (tab) tab.focus({ preventScroll:true });
      }
    },
    setObservationTab: function(value, btn) {
      if (value === 'compare' && btn) {
        if (S.compareTransitionTimer) return;
        var ok = window.MebiObservation.save(S);
        render(false);
        if (!ok) return;
        animateSave(btn, function() {
          window.MebiObservation.setTab(S, 'compare');
          render(false);
          var panel = document.getElementById('observationPanel');if(panel)panel.scrollTop=0;
        });
        return;
      }
      var ok = window.MebiObservation.setTab(S, value);
      render(false);
      if (!ok) return;
      var dock = document.getElementById('benchDock');
      if (dock) dock.scrollTop = 0;
      var panel = document.getElementById('observationPanel');
      if (panel) panel.scrollTop = 0;
    },
    openScienceKey: function() {
      if (!window.MebiObservation.openKey(S)) return;
      // In the open review dialog, swap its body in place so the dialog stays open.
      var dlg = document.getElementById('explanationPredictionDialog'), body = document.getElementById('observationPanelModal');
      if (dlg && dlg.open && body) body.innerHTML = window.MebiObservation.reviewBodyHTML(S);
      else render(false);
      var title = document.getElementById('scienceKeyTitle');
      if (title) { title.focus({ preventScroll:true }); if (title.scrollIntoView) title.scrollIntoView({ block:'nearest' }); }
    },
    saveObservationReflection: function() {
      window.MebiObservation.saveReflection(S);
      render(false);
    },
    backToObservation: function() {
      S.particleInspection = null; S.explanationReview = null; S.screen = 'lab'; S.labStep = 'observed';
      window.MebiObservation.get(S).tab = 'observe'; window.MebiObservation.showLab(S, false); render(false);
    },
    saveExplanation: function() {
      if (S.screen !== 'card') return;
      window.MebiExplanation.save(S);
      render(false);
    },
    toModel: function(arg, btn) {
      if (!window.MebiExplanation.eligible(S)) return;
      if (!window.MebiExplanation.save(S)) { S.screen='card'; render(false); return; }
      function executeToModel() {
        var dlg=document.getElementById('explanationPredictionDialog');if(dlg&&dlg.open)dlg.close();
        S.reasonsReview=false; S.explanationFeedback=null;
        S.stageReview=null; S.particleInspection=null; S.explanationReview=null; S.screen='model'; render(false);
        var panel=document.querySelector('.model-content');if(panel)panel.scrollTop=0;
      }
      animateSave(btn, executeToModel);
    },
    // Job 3 · A (teacher review): the first save of the explanation unlocks the "Neden?" reasons and
    // opens them in the review dialog; its footer goes on to the model stage.
    saveExplanationAndShowReasons: function(arg, btn) {
      if (!window.MebiExplanation.eligible(S)) return;
      if (!window.MebiExplanation.save(S)) { S.screen='card'; render(false); return; }
      animateSave(btn, function() {
        window.MebiObservation.openReasons(S);
        S.reasonsReview = true;
        render(false);
        actions.openPredictionDialog();
        var title = document.getElementById('scienceKeyTitle');
        if (title) { title.focus({ preventScroll:true }); if (title.scrollIntoView) title.scrollIntoView({ block:'nearest' }); }
      });
    },
    // Job 6 · A: save, then the feedback card (own answer | scientific explanation | feedback).
    // Opening it also unlocks the job 3 reasons, which the card's middle button shows.
    saveExplanationAndShowFeedback: function(arg, btn) {
      if (!window.MebiExplanation.eligible(S)) return;
      if (!window.MebiExplanation.save(S)) { S.screen='card'; render(false); return; }
      animateSave(btn, function() {
        window.MebiObservation.openReasons(S);
        S.explanationFeedback = window.MebiExplanation.get(S).observationId;
        render(false);
        var title = document.getElementById('expFbTitle'), back = document.querySelector('[data-exp-fb-backdrop]');
        if (title) title.focus({ preventScroll:true });
        if (back) back.addEventListener('keydown', function(event) { if (event.key === 'Escape') { event.stopPropagation(); actions.closeExplanationFeedback(); } });
      });
    },
    closeExplanationFeedback: function() {
      if (!S.explanationFeedback) return;
      S.explanationFeedback = null;
      render(false);
      var button = document.getElementById('toModelButton');
      if (button) button.focus({ preventScroll:true });
    },
    feedbackToReasons: function() {
      S.explanationFeedback = null;
      S.reasonsReview = true;
      render(false);
      actions.openPredictionDialog();
      var title = document.getElementById('scienceKeyTitle');
      if (title) { title.focus({ preventScroll:true }); if (title.scrollIntoView) title.scrollIntoView({ block:'nearest' }); }
    },
    showReason: function(key) {
      // One reason open at a time. The pressed button stays under the finger: closing a reason above
      // it would pull the list up, so its scroller is shifted back by the same amount; then the
      // opened reason is brought into view if it falls below the visible part.
      var sel = '.key-why-btn[data-arg="' + key + '"]';
      var scrollerOf = function(el) { for (var n = el && el.parentElement; n && n !== document.body; n = n.parentElement) { var oy = getComputedStyle(n).overflowY; if ((oy === 'auto' || oy === 'scroll') && n.scrollHeight > n.clientHeight + 1) return n; } return null; };
      var before = document.querySelector(sel), top0 = before ? before.getBoundingClientRect().top : null;
      if (!window.MebiObservation.showReason(S, key)) return;
      if (before && slideReason(before, key, scrollerOf(before))) return;
      var dlg = document.getElementById('explanationPredictionDialog'), body = document.getElementById('observationPanelModal');
      if (dlg && dlg.open && body) body.innerHTML = window.MebiObservation.reviewBodyHTML(S);
      else render(false);
      var btn = document.querySelector(sel), scroller = scrollerOf(btn);
      if (btn && scroller && top0 != null) scroller.scrollTop += btn.getBoundingClientRect().top - top0;
      var box = document.getElementById('keyWhy-' + key);
      if (box) {
        box.focus({ preventScroll:true });
        if (scroller) {
          var sr = scroller.getBoundingClientRect(), br = box.getBoundingClientRect();
          if (br.bottom > sr.bottom - 8) scroller.scrollTop += Math.min(br.bottom - sr.bottom + 12, br.top - sr.top - 8);
        }
      } else if (btn) btn.focus({ preventScroll:true });
    },
    backToExplanation: function() {
      if (S.screen!=='model') return;
      S.screen='card';window.MebiExplanation.setStep(S,2);render(false);
    },
    saveModel: function() {
      if(S.screen!=='model')return;
      window.MebiModel.save(S);
      render(false);
      var feedback=document.getElementById('modelStatus');if(feedback)feedback.scrollIntoView({block:'nearest'});
    },
    saveModelAndToEquation: function(arg, btn) {
      if(S.screen!=='model')return;
      var draft=window.MebiModel.get(S);
      var valid=window.MebiModel.check(S);
      if(!valid){
        render(false);
        var feedback=document.getElementById('modelStatus');
        if(feedback)feedback.scrollIntoView({block:'nearest'});
        return;
      }
      window.MebiModel.save(S);
      window.MebiModel.updateSpeciesFeedback(document.getElementById('modelCard'),S);
      function executeAdvance() {
        draft.subView='equation';
        window.MebiModel.persist(S);
        render(false);
        var content=document.querySelector('.model-content');
        if(content)content.scrollTop=0;
      }
      animateSave(btn, executeAdvance);
    },
    closeModelHelpModal: function() {
      if(S.screen!=='model')return;
      var draft=window.MebiModel.get(S);
      draft.helpPopupShown=true;
      var modal=document.getElementById('modelHelpModal');
      if(modal)modal.classList.add('is-hidden');
    },
    checkModel: function() { if(S.screen==='model')window.MebiModel.check(S); },
    setModelSubView: function(arg, btn) {
      if (S.screen !== 'model') return;
      var view = arg || (btn && btn.dataset && btn.dataset.arg) || 'relationships';
      window.MebiModel.setSubView(S, view);
      render(false);
      var content = document.querySelector('.model-content');
      if (content) content.scrollTop = 0;
    },
    addEquationTerm: function(arg, btn) {
      if (S.screen !== 'model') return;
      var side = (btn && btn.dataset && btn.dataset.side) || (arg && arg.side);
      var kind = (btn && btn.dataset && btn.dataset.kind) || (arg && arg.kind);
      if (side && kind) {
        window.MebiModel.addTerm(S, side, kind);
        render(false);
      }
    },
    removeEquationTerm: function(arg, btn) {
      if (S.screen !== 'model') return;
      var side = (btn && btn.dataset && btn.dataset.side) || (arg && arg.side);
      var idx = (btn && btn.dataset && parseInt(btn.dataset.index, 10)) != null ? parseInt(btn.dataset.index, 10) : (arg && arg.index);
      if (side && !isNaN(idx)) {
        window.MebiModel.removeTerm(S, side, idx);
        render(false);
      }
    },
    stepEquationCoeff: function(arg, btn) {
      if (S.screen !== 'model') return;
      var side = (btn && btn.dataset && btn.dataset.side) || (arg && arg.side);
      var idx = (btn && btn.dataset && parseInt(btn.dataset.index, 10)) != null ? parseInt(btn.dataset.index, 10) : (arg && arg.index);
      var delta = (btn && btn.dataset && parseInt(btn.dataset.delta, 10)) || (arg && arg.delta) || 1;
      if (side && !isNaN(idx)) {
        window.MebiModel.stepCoefficient(S, side, idx, delta);
        render(false);
      }
    },
    setEquationCoeff: function(arg, btn) {
      if (S.screen !== 'model') return;
      var side = (btn && btn.dataset && btn.dataset.side) || (arg && arg.side);
      var idx = (btn && btn.dataset && parseInt(btn.dataset.index, 10)) != null ? parseInt(btn.dataset.index, 10) : (arg && arg.index);
      var val = (arg && arg.value != null ? arg.value : (btn && btn.value)) || 1;
      if (side && !isNaN(idx)) {
        window.MebiModel.setCoefficient(S, side, idx, val);
        render(false);
      }
    },
    clearEquationDraft: function() {
      if (S.screen !== 'model') return;
      window.MebiModel.clearEquation(S);
      render(false);
    },
    quickAddPlaceholder: function(arg, btn) {
      if (S.screen !== 'model') return;
      var side = (btn && btn.dataset && btn.dataset.side) || arg || 'reactants';
      window.MebiModel.quickAddPlaceholder(S, side);
      render(false);
    },
    dismissBalancedModal: function() {
      if (window.MebiAudio) window.MebiAudio.playClick();
      var draft = window.MebiModel.get(S);
      if (draft) draft.showBalancedModal = false;
      render(false);
    },
    dismissCompletionModal: function() {
      if (window.MebiAudio) window.MebiAudio.playClick();
      S.showCompletionModal = false;
      render(false);
    },
    viewCollectionFromCompletion: function() {
      if (window.MebiAudio) window.MebiAudio.playClick();
      S.showCompletionModal = false;
      actions.goCollection();
    },
    startNewExperiment: function() {
      if (window.MebiAudio) window.MebiAudio.playClick();
      S.showCompletionModal = false;
      S.experimentCompleted = false;
      var draft = window.MebiModel.get(S);
      if (draft) {
        draft.showBalancedModal = false;
        draft.hasCelebrated = false;
      }
      actions.goPool();
    },
    checkEquation: function() {
      if (S.screen !== 'model') return;
      window.MebiModel.checkEquation(S);
      render(false);
    },
    saveEquation: function(arg, btn) {
      if (S.screen !== 'model') return;
      if (window.MebiModel.saveEquation(S)) {
        var rx = S.activeReaction, draft = window.MebiModel.get(S), pair = [S.selectedSlot1, S.selectedSlot2].sort().join('|');
        var item = {
          r1: window.MebiData.getReagent(S.selectedSlot1).f,
          r2: window.MebiData.getReagent(S.selectedSlot2).f,
          type: rx.canonical,
          eq: window.MebiModel.summary(S),
          pair: pair,
          condition: rx.condition || null,
          first: rx.pourFirst || null,
          reaction: rx.typeCategory !== 'none',
          explanationId: S.observation.record ? S.observation.record.id : null,
          model: {
            type: 'particle-relationships',
            record: draft.revisions && draft.revisions.length ? draft.revisions[draft.revisions.length - 1] : null,
            equation: draft.equationDraft,
            // Readable copies for the collection's "Modelimi gör" view.
            equationText: window.MebiModel.equationText(S),
            development: window.MebiModel.development(S),
            savedAt: new Date().toISOString()
          }
        };
        // Teacher review: identity = pair + condition + order + experiment id (storeCollectionEntry).
        item.first = S.selectedSlot1; item.experimentId = collectionExperimentId();
        storeCollectionEntry(item);
        if (!saveCollectionToStorage()) draft.storageError = true;
        S.experimentCompleted = true;
        draft.showBalancedModal = false;
        animateSave(btn, function() { S.showCompletionModal = true; render(false); });
        return;
      }
      render(false);
      var feedback = document.getElementById('modelStatus'); if (feedback) feedback.scrollIntoView({ block: 'nearest' });
    },
    dismissNonReactionNotice: function() {
      if (!window.MebiNonReaction || !window.MebiNonReaction.scenario(S)) return;
      window.MebiNonReaction.get(S).notice=null;
      render(false);
      var button=document.querySelector('[data-action="saveNonReaction"]');if(button)button.focus({preventScroll:true});
    },
    saveNonReaction: function(arg, btn) {
      if (S.screen !== 'model' || !window.MebiNonReaction || !window.MebiNonReaction.scenario(S)) return;
      var record=window.MebiNonReaction.save(S);
      if (record) {
        var pair=[S.selectedSlot1,S.selectedSlot2].sort().join('|');
        var item={r1:window.MebiData.getReagent(S.selectedSlot1).f,r2:window.MebiData.getReagent(S.selectedSlot2).f,
          pair:pair,condition:(S.activeReaction&&S.activeReaction.condition)||null,reaction:false,type:'Bu koşullarda belirgin tepkime gözlenmez',
          eq:'Bu koşullarda belirgin ürün oluşumu gözlenmedi. '+record.reason,
          explanationId:S.observation.record?S.observation.record.id:null,model:{type:'nonreaction-inventory',record:record,equation:null}};
        item.first=S.selectedSlot1;item.experimentId=collectionExperimentId();
        storeCollectionEntry(item);
        if (saveCollectionToStorage()) {
          S.experimentCompleted=true;
          animateSave(btn,function(){window.MebiNonReaction.showSaveNotice(S,true);render(false);});
          return;
        }
        else {var draft=window.MebiNonReaction.get(S);draft.storageError=true;draft.saved=false;}
      }
      window.MebiNonReaction.showSaveNotice(S,false);
      render(false);
    },
    setExplanationStep: function(value) {
      if (S.screen !== 'card' || !window.MebiExplanation.setStep(S, value)) return;
      render(false);
      var content = document.querySelector('.explanation-content'); if(content)content.scrollTop=0;
      var heading = document.getElementById('explanationTitle'); if(heading)heading.focus({preventScroll:true});
    },
    reviewExplanationExperiment: function() {
      if (S.screen !== 'card' || !window.MebiExplanation.eligible(S)) return;
      S.explanationReview = {elapsed:0,frameAt:null,observationId:S.observation.record.id,scroll:(document.querySelector('.masa .masa-gorev-ic') || document.querySelector('.explanation-content'))?.scrollTop || 0};
      S.screen = 'lab'; S.particleInspection = null; render(false);
    },
    toggleExplanationReplay: function() {
      var replay = S.explanationReview;
      if (!replay || replay.elapsed >= window.MebiExperiment.REPLAY_SECONDS) return;
      replay.paused = !replay.paused; replay.frameAt = null;
      window.MebiExperiment.updateReviewCard(replay, null);
    },
    restartExplanationReplay: function() {
      var replay = S.explanationReview;
      if (!replay) return;
      replay.elapsed = 0; replay.frameAt = null; replay.paused = false; replay.kare = null;
      window.MebiExperiment.updateReviewCard(replay, null);
    },
    // Teacher review: when the observation differs from the model's expected sign, the experiment can be
    // watched again from the comparison (same replay as in the explanation step; the record is unchanged).
    replayFromObservation: function() {
      var o = window.MebiObservation.get(S);
      if (S.screen !== 'lab' || S.labStep !== 'observed' || !o.record) return;
      S.explanationReview = {elapsed:0,frameAt:null,observationId:o.record.id,from:'observation',scroll:document.getElementById('observationPanel')?.scrollTop || 0};
      S.particleInspection = null; render(false);
    },
    closeExplanationExperiment: function() {
      if (!S.explanationReview) return;
      if (S.explanationReview.from === 'observation') {
        var back = S.explanationReview.scroll; S.explanationReview = null;
        var obs = window.MebiObservation.get(S); obs.tab = 'compare'; obs.labVisible = false; render(false);
        var panel = document.getElementById('observationPanel'); if (panel) panel.scrollTop = back;
        return;
      }
      var scroll = S.explanationReview.scroll;
      S.explanationReview = null; S.screen = 'card'; render(false);
      var content = document.querySelector('.masa .masa-gorev-ic') || document.querySelector('.explanation-content'); if(content)content.scrollTop=scroll;
      var heading = document.getElementById('explanationTitle'); if(heading)heading.focus({preventScroll:true});
    },
    toCard: function(arg, btn) {
      if (S.screen !== 'lab' || S.labStep !== 'observed' || !window.MebiObservation.get(S).record) return;
      if (window.MebiAudio) window.MebiAudio.playClick();
      var obs = window.MebiObservation.get(S);
      if (obs && obs.reflection && obs.reflection.trim()) {
        window.MebiObservation.saveReflection(S);
      }
      animateSave(btn,function(){S.screen = 'card';render();});
    },
    openParticleInspection: function(view) {
      if (window.MebiParticleInspection.eligible(S) && !(window.LabScene && window.LabScene.available) && window.showMebiToast) { window.showMebiToast('info', 'Üç boyutlu (3B) görünüm açılamadı', 'Bu cihaz 3B sahneyi desteklemiyor. Gözlem kaydın ve model kartı aynı verileri gösterir.'); return; }
      if (!window.MebiParticleInspection.eligible(S) || !window.LabScene || !window.LabScene.available || !/^(before|reaction|after)$/.test(view)) return;
      var previous = S.particleInspection;
      // "Sonra" is the reaction replay parked at its end (the card shows the summary there).
      var startAt = view === 'after' ? 16 : 0; if (view === 'after') view = 'reaction';
      if (S.screen === 'card') { var draft = window.MebiExplanation.get(S); draft.visits++; window.MebiExplanation.persist(S); }
      if (S.screen === 'model') { var modelDraft = window.MebiModel.get(S); modelDraft.inspected3D = true; window.MebiModel.persist(S); }
      S.particleInspection = {view:view,micro:true,time:startAt,revision:(previous ? previous.revision : 0)+1,returnScreen:previous ? previous.returnScreen : S.screen,cardScroll:previous ? previous.cardScroll : (document.querySelector('.explanation-content,.model-content')?.scrollTop || 0)};
      S.screen='lab'; S.labStep='observed'; render(false);
    },
    closeParticleInspection: function() {
      var inspection=S.particleInspection;if(!inspection)return;
      S.particleInspection=null;S.screen=['card','model'].includes(inspection.returnScreen)?inspection.returnScreen:'lab';
      if(S.screen==='lab')window.MebiObservation.showLab(S,false);render(false);
      if(['card','model'].includes(S.screen)){var panel=document.querySelector('.explanation-content,.model-content');if(panel)panel.scrollTop=inspection.cardScroll||0;// Back on the button that opened the 3D view. Never the text editor: on a phone, focusing it
      // opens the on-screen keyboard although the student only came back from the model.
      var target=document.querySelector('#modelCard [data-model-3d]')||document.querySelector('#app :is(#explanationCard,#modelCard,.model-content) [data-action="openParticleInspection"][data-arg="before"]')||document.getElementById('modelStepTitle')||document.getElementById('explanationTitle');if(target){if(/^H\d$/.test(target.tagName)&&!target.hasAttribute('tabindex'))target.setAttribute('tabindex','-1');target.focus({preventScroll:true});}}
    },
    seekParticleInspection: function(value) {var p=S.particleInspection;if(!p||p.view!=='reaction')return;p.time=Math.max(0,Math.min(16,Number(value)||0));p.revision++;window.MebiParticleInspection.paint(S);},
    setCollectionFilter: function(filter) {
      S.collectionFilter = filter;
      render(false);
    },
    // Card → detail (desktop panel / phone page); an empty argument goes back to the list.
    selectCollectionEntry: function(value) {
      if (S.screen !== 'collection') return;
      var index = value === '' || value == null ? null : Number(value);
      S.collectionSelected = index !== null && S.collection[index] ? index : null;
      S.collectionView = 'summary'; S.reportPicker = false;
      render(false);
      // Telefonda ayrıntı çekmecede: karta dokununca açılır, "← Günlük" kapatır.
      if (window.MebiMasa && window.MebiMasa.ekran() !== 'masa') {
        if (S.collectionSelected !== null) window.MebiMasa.cekmeceAc(); else window.MebiMasa.cekmeceKapat();
      }
      var focus = document.querySelector(S.collectionSelected !== null ? '.collection-detail-formula' : '.collection-card[data-arg="' + value + '"], .collection-card');
      if (focus) { if (focus.tagName === 'H3') focus.setAttribute('tabindex', '-1'); focus.focus({ preventScroll: true }); }
    },
    setCollectionTab: function(value) {
      if (S.screen !== 'collection' || S.collectionSelected == null) return;
      S.collectionView = value === 'model' || value === 'compare' ? value : 'summary';
      render(false);
      var on = document.querySelector('.gp-sekme.is-on'); if (on) on.focus({ preventScroll: true });
    },
    toggleCollectionModel: function() {
      if (S.screen !== 'collection' || S.collectionSelected == null) return;
      S.collectionView = S.collectionView === 'model' ? 'summary' : 'model';
      render(false);
      // Wide model card: focus moves into it; Escape or a click on the backdrop closes it and focus returns.
      var open = S.collectionView === 'model', back = document.querySelector('[data-collection-model-backdrop]');
      var focus = document.querySelector(open ? '#collectionModelTitle' : '#masaYan [data-action="toggleCollectionModel"]');
      if (focus) focus.focus({ preventScroll: true });
      if (back) {
        back.addEventListener('click', function(event) { if (event.target === back) actions.toggleCollectionModel(); });
        back.addEventListener('keydown', function(event) { if (event.key === 'Escape') { event.stopPropagation(); actions.toggleCollectionModel(); } });
      }
    },
    // Job 8: teacher report (G-A picker in the footer, G-B on one experiment's detail).
    toggleReportPicker: function() {
      if (S.screen !== 'collection') return;
      S.reportPicker = !S.reportPicker;
      render(false);
      var pop = document.querySelector('[data-report-pop]');
      if (pop) {
        var first = pop.querySelector('input[data-report-pick]:not([disabled])'); if (first) first.focus({ preventScroll: true });
        pop.addEventListener('keydown', function(event) { if (event.key === 'Escape') { event.stopPropagation(); actions.toggleReportPicker(); } });
      } else {
        var btn = document.querySelector('[data-action="toggleReportPicker"]'); if (btn) btn.focus({ preventScroll: true });
      }
    },
    openTeacherReport: function() {
      var R = window.MebiTeacherReport, pop = document.querySelector('[data-report-pop]');
      if (!R || !pop) return;
      var picks = Array.prototype.map.call(pop.querySelectorAll('input[data-report-pick]:checked'), function(i) { return Number(i.dataset.reportPick); });
      var name = (document.getElementById('reportStudentName') || {}).value || '', msg = document.getElementById('reportPickMsg');
      if (!picks.length) { if (msg) msg.textContent = 'En az bir deney seç.'; return; }
      if (!R.open(picks, name.trim())) { if (msg) msg.textContent = 'Tarayıcı yeni sekmeyi engelledi. Açılır pencerelere izin verip yeniden dene.'; return; }
      S.reportPicker = false;
      render(false);
    },
    printCollectionEntry: function(value) {
      var R = window.MebiTeacherReport, index = Number(value);
      if (!R || !S.collection[index]) return;
      if (!R.open([index]) && window.MebiUI && window.MebiUI.showToast) window.MebiUI.showToast('info', 'Rapor açılamadı', 'Tarayıcı yeni sekmeyi engelledi. Açılır pencerelere izin verip yeniden dene.', 3500);
    },
    // Start the same pair again from the prediction step (a fresh attempt; the saved card stays as it is).
    setSelfAssessment: function(value) {
      var p = String(value).split(':'), c = S.collection[Number(p[0])], v = Number(p[2]);
      if (!c || !/^(observation|evidence|model|revision)$/.test(p[1]) || [0, 1, 2].indexOf(v) < 0) return;
      c.selfAssessment = Object.assign({}, c.selfAssessment || {}); c.selfAssessment[p[1]] = v;
      saveCollectionToStorage();
      var panel = document.querySelector('#masaYan .masa-yan-ic'), top = panel ? panel.scrollTop : 0;
      render(false);
      panel = document.querySelector('#masaYan .masa-yan-ic'); if (panel) panel.scrollTop = top;
    },
    openCollectionCompare: function(value) {
      var i = Number(value), c = S.collection[i]; if (!c) return;
      var others = collectionSiblings(c); if (!others.length) return;
      // The other card of the same pair: a different condition first, otherwise the latest run.
      var pick = others.filter(function(x) { return (x.o.condition || null) !== (c.condition || null); })[0] || others[others.length - 1];
      S.collectionCompare = [Math.min(i, pick.i), Math.max(i, pick.i)];
      S.collectionView = 'summary';
      render(false);
    },
    closeCollectionCompare: function() { S.collectionCompare = null; render(false); },
    replayCollectionEntry: function(value) {
      var c = S.collection[Number(value)], ids = c && collectionReagentIds(c);
      if (!ids) return;
      if (window.MebiAudio) window.MebiAudio.playClick();
      ++fillToken; S.isFilling = false;
      S.searchQuery = ''; S.categoryFilter = 'all';
      S.collectionSelected = null; S.collectionView = 'summary';
      S.showCompletionModal = false; S.experimentCompleted = false;
      S.resumeScreen = null; S.resumeLabStep = null;
      S.stageReview = null; S.particleInspection = null; S.explanationReview = null;
      S.screen = 'pool';
      S.selectedSlot1 = ids[0]; S.selectedSlot2 = ids[1];
      // A pair with an unseen safety notice stops on the selection screen so the notice is read first.
      S.safetyNoticeOpen = false;
      if (window.MebiData.safetyNotice(ids[0], ids[1])) {
        if (!S.safetyNoticeSeen) S.safetyNoticeSeen = {};
        if (!S.safetyNoticeSeen[safetyPairKey()]) { S.safetyNoticeOpen = true; render(); return; }
      }
      enterPredictionScreen();
      render();
    },
    clearCollection: function() {
      function doClear() {
        if (window.MebiAudio) window.MebiAudio.playClick();
        S.collectionSelected = null; S.collectionView = 'summary'; S.reportPicker = false;
        S.collection = [];
        saveCollectionToStorage();
        clearSavedRecords();
        render();
        if (window.MebiUI && window.MebiUI.showToast) {
          window.MebiUI.showToast('info', 'Günlük Sıfırlandı', 'Kayıtlı tüm deneyler temizlendi.', 2500);
        }
      }
      if (window.MebiUI && window.MebiUI.openResetModal) {
        window.MebiUI.openResetModal(S.collection.length, doClear);
      } else {
        var approved = typeof window.confirm === 'function' && window.confirm('Bu işlem, bu tarayıcıda kayıtlı deneylerinizi ve mevcut ilerlemenizi siler. Devam etmek istiyor musunuz?');
        if (approved) doClear();
      }
    },
    undoLast: function() {
      if (window.MebiAudio) window.MebiAudio.playClick();
      if (HISTORY.length > 0) {
        var prev = JSON.parse(HISTORY.pop());
        if (prev.screen === 'pool') {
          prev.selectedSlot1 = null;
          prev.selectedSlot2 = null;
          prev.activeReaction = null;
          prev.prediction = [];
        }
        ++fillToken; prev.isFilling = false;
        S = prev;
        var previousTransfer = S.experiment ? S.experiment.transfer : (S.poured ? 1 : 0);
        window.MebiExperiment.reset(S, true);
        S.experiment.transfer = previousTransfer;
        if (S.labStep === 'pouring') S.labStep = 'ready';
        render();
      } else {
        if (S.screen === 'lab') {
          if (S.labStep === 'observed') {
            actions.restartExperiment();
            return;
          } else if (S.labStep === 'ready') {
            if (!window.MebiPrediction.started(S)) S.labStep = 'predictionSaved';
          } else {
            S.screen = 'pool';
            S.selectedSlot1 = null;
            S.selectedSlot2 = null;
            S.activeReaction = null;
            S.prediction = [];
          }
        } else if (S.screen === 'model') {
          S.screen = 'card';
        } else if (S.screen === 'card') {
          S.screen = 'lab';
          S.labStep = 'observed';

        } else if (S.screen === 'pool') {
          S.screen = 'menu';
        } else if (S.screen === 'collection') {
          if (S.resumeScreen && S.resumeScreen !== 'collection' && S.resumeScreen !== 'menu') {
            S.screen = S.resumeScreen;
            if (S.screen === 'lab' && S.resumeLabStep) S.labStep = S.resumeLabStep;
          } else {
            S.screen = 'menu';
          }
        }
        render();
      }
    }
  };

  function dispatch(action, arg, btn) {
    if (!actions[action]) return;
    if (S.saveTransition) return;
    if (/^(startNewExperiment|viewCollectionFromCompletion)$/.test(action) && window.MebiNonReaction && window.MebiNonReaction.scenario(S)) window.MebiNonReaction.get(S).notice=null;
    if (S.pendingRepeatPair && action !== 'confirmRepeatPair' && action !== 'cancelRepeatPair') return;
    if (/^(goMenu|goHome|goPool|changeReactants|resumeExperiment|goCollection|viewCollectionItem|startNewExperiment|viewCollectionFromCompletion)$/.test(action)) S.stageReview = null;
    if (!/^(navigateStage|closeStageReview|toggleStageHeader|toggleOlcumAlani|setDeneySekme|cancelExperimentSafety|setObservationChoice|saveObservation|saveObservationAndProceed|openPredictionDialog|closePredictionDialog|setCollectionFilter|setObservationTab|saveObservationReflection|showObservationDesk|openObservationCard|toggleSafetyCheck|toggleAllSafetyChecks|acceptExperimentSafety|openParticleInspection|closeParticleInspection|toggleParticleNormal|seekParticleInspection|backToObservation|saveExplanation|saveExplanationAndShowReasons|saveExplanationAndShowFeedback|closeExplanationFeedback|feedbackToReasons|submitTemperatureReading|showReason|toModel|saveModel|checkModel|checkModelDock|backToExplanation|setExplanationStep|reviewExplanationExperiment|closeExplanationExperiment|setModelSubView|addEquationTerm|removeEquationTerm|stepEquationCoeff|setEquationCoeff|clearEquationDraft|quickAddPlaceholder|checkEquation|saveEquation|saveModelAndToEquation|closeModelHelpModal|dismissBalancedModal|dismissCompletionModal|viewCollectionFromCompletion|startNewExperiment)$/.test(action) && action !== 'undoLast' && action !== 'openSafetyNotice' && action !== 'closeSafetyNotice' && action !== 'toggleTheme' && action !== 'toggleAudio' && action !== 'zoomParticle' && action !== 'toggleFullscreen' && action !== 'testOrientation') {
      HISTORY.push(JSON.stringify(S));
      if (HISTORY.length > 40) HISTORY.shift();
    }
    actions[action](arg, btn);
  }

  /* ----------------- 6. RENDER VE GİRDİ BAĞLANTILARI ----------------- */
  var SCREENS = {
    menu: screenMenu,
    pool: screenPool,
    lab: screenLab,
    card: screenCard,
    model: screenModel,
    collection: screenCollection
  };


  // Saving is a note, not a verdict (teacher feedback): a neutral grey ring, the same for every
  // answer, and a line that says where the answer will be tested.
  var SAVE_TEST_NOTE = {
    beginExperiment: 'Deneyde gözleminle karşılaştıracaksın',
    saveObservationAndProceed: 'Şimdi tahmininle ve bilimsel gözlemle karşılaştıracaksın',
    saveObservation: 'Şimdi tahmininle ve bilimsel gözlemle karşılaştıracaksın',
    toCard: 'Açıklama adımında tahmininle karşılaştıracaksın',
    toModel: 'Modelde taneciklerle sınayacaksın',
    saveModelAndToEquation: 'Denklemde atom ve yük korunumuyla sınayacaksın',
    saveEquation: 'Laboratuvar günlüğüne eklendi',
    saveNonReaction: 'Laboratuvar günlüğüne eklendi'
  };
  function saveProgressHTML(action) {
    var note = SAVE_TEST_NOTE[action] || '';
    return '<span class="mebi-saving-indicator" role="status">' +
      '<span class="mebi-saving-ring">' +
        '<svg viewBox="0 0 32 32"><circle class="ring-bg" cx="16" cy="16" r="12"></circle><circle class="ring-bar" cx="16" cy="16" r="12"></circle></svg>' +
      '</span>' +
      '<span class="ring-copy"><span class="ring-text">Yanıtın kaydedildi</span>' +
      (note ? '<span class="ring-sub">' + note + '</span>' : '') + '</span>' +
    '</span>';
  }

  // Keep the same neutral ring visible for every save-and-advance action.
  function animateSave(btn, complete) {
    if (!btn) { complete(); return; }
    if (S.saveTransition) return;
    S.saveTransition={action:btn.dataset.action};
    paintSaveTransition();
    setTimeout(function(){S.saveTransition=null;complete();},700);
  }
  function paintSaveTransition() {
    if(!S.saveTransition)return;
    var buttons=document.querySelectorAll('[data-action="'+S.saveTransition.action+'"]');
    buttons.forEach(function(button){
      button.disabled=true;
      button.setAttribute('aria-busy','true');
      if(!button.previousElementSibling || !button.previousElementSibling.classList.contains('mebi-saving-indicator'))button.insertAdjacentHTML('beforebegin',saveProgressHTML(S.saveTransition.action));
    });
  }

  // Card to card: the old card fades out with a small lift, then the new one fades in under the
  // header band. The cards themselves are unchanged.
  var lastCardKey = null, CARD_SWAP_MS = 340, CARD_SWAP_EASE = 'cubic-bezier(.22,.8,.24,1)';
  function cardMotionOK() {
    // Automated checks (navigator.webdriver) read the new card at once, without a copy of the old one.
    return !!(document.body.animate && !navigator.webdriver && !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches));
  }
  function cardChanged(key) {
    var changed = lastCardKey !== null && lastCardKey !== key;
    lastCardKey = key;
    return changed;
  }
  function takeCardGhost(app) {
    if (!cardMotionOK()) return null;
    var card = app.querySelector('.is-header-attached');
    if (!card || card.id === 'observationCard' && card.classList.contains('is-collapsed')) return null;
    var r = card.getBoundingClientRect();
    if (!r.width || !r.height || r.bottom <= 0) return null;
    var ghost = card.cloneNode(true);
    // Rules scoped by id (#modelCard svg …) no longer reach the copy, so an unsized icon would draw
    // huge; fix every svg at the size it has now.
    var liveSvgs = card.querySelectorAll('svg'), ghostSvgs = ghost.querySelectorAll('svg');
    Array.prototype.forEach.call(liveSvgs, function(svg, i) {
      var g = ghostSvgs[i], b = svg.getBoundingClientRect();
      if (!g) return;
      if (!b.width || !b.height) { g.style.setProperty('display', 'none', 'important'); return; }
      g.style.setProperty('width', b.width + 'px', 'important'); g.style.setProperty('height', b.height + 'px', 'important');
      var look = window.getComputedStyle(svg);
      g.style.setProperty('fill', look.fill); g.style.setProperty('stroke', look.stroke);
    });
    // A picture of the old card only: no ids, actions or focus targets.
    [ghost].concat(Array.prototype.slice.call(ghost.querySelectorAll('[id],[data-action],[tabindex],button,input,textarea,select,a'))).forEach(function(el) {
      if (el.id) el.setAttribute('data-ghost-id', el.id);
      el.removeAttribute('id'); el.removeAttribute('data-action'); el.removeAttribute('data-arg');
    });
    ghost.classList.remove('is-header-attached');
    ghost.setAttribute('aria-hidden', 'true');
    ghost.setAttribute('inert', '');
    ghost.setAttribute('data-floating-ghost', 'card-swap');
    var css = window.getComputedStyle(card);
    ghost.style.cssText += ';position:fixed!important;left:' + r.left + 'px!important;top:' + r.top + 'px!important;width:' + r.width + 'px!important;height:' + r.height + 'px!important;' +
      'right:auto!important;bottom:auto!important;margin:0!important;max-height:none!important;transform:none!important;animation:none!important;transition:none!important;z-index:8!important;pointer-events:none!important;' +
      'border-top-left-radius:0!important;border-top-right-radius:0!important;border-bottom-left-radius:' + css.borderBottomLeftRadius + '!important;border-bottom-right-radius:' + css.borderBottomRightRadius + '!important;';
    return { el: ghost, radius: css.borderBottomLeftRadius };
  }
  function playCardSwap(app, ghost) {
    var next = app.querySelector('.is-header-attached');
    if (!ghost) return;
    // Ids the new screen does not use go back on the copy, so rules scoped by them (#modelCard …)
    // keep drawing it as it was.
    [ghost.el].concat(Array.prototype.slice.call(ghost.el.querySelectorAll('[data-ghost-id]'))).forEach(function(el) {
      var id = el.getAttribute('data-ghost-id');
      if (id && !document.getElementById(id)) el.id = id;
    });
    app.appendChild(ghost.el);
    // A short fade, not a fold: folding the card up under the band left only its lower edge in
    // view, which read as a strip shrinking across the middle of the screen.
    var up = ghost.el.animate([
      { opacity: 1, translate: '0 0' },
      { opacity: 0, translate: '0 -10px' }
    ], { duration: CARD_SWAP_MS * .6, easing: 'ease-in', fill: 'forwards' });
    var drop = function() { if (ghost.el.parentNode) { ghost.el.parentNode.removeChild(ghost.el); scheduleStageLayout(); } };
    up.onfinish = drop; up.oncancel = drop;
    window.setTimeout(drop, CARD_SWAP_MS + 400);
    // The observation strip brings its own entrance (js/floating-cards.js).
    if (!next || next.id === 'observationCard' && next.classList.contains('is-collapsed')) return;
    next.setAttribute('data-card-swap', '');
    var down = next.animate([
      { opacity: 0, translate: '0 -10px' },
      { opacity: 1, translate: '0 0' }
    ], { duration: CARD_SWAP_MS, delay: CARD_SWAP_MS * .45, easing: CARD_SWAP_EASE, fill: 'backwards' });
    var settle = function() { next.removeAttribute('data-card-swap'); scheduleStageLayout(); };
    down.onfinish = settle; down.oncancel = settle;
  }
  function render(scrollTop) {
    var app = document.getElementById('app');
    if (!app) return;
    var nextHeaderScreen = S.screen + '|' + (S.stageReview || '') + '|' + !!S.particleInspection + '|' + stageIndex();
    if (headerScreenKey !== nextHeaderScreen) { headerScreenKey = nextHeaderScreen; S.headerCollapsed = mobileHeaderDevice(); }
    if(S.explanationReview && (S.screen!=='lab'||S.stageReview||!S.observation?.record||S.explanationReview.observationId!==S.observation.record.id))S.explanationReview=null;
    if(S.particleInspection && (S.screen!=='lab'||S.stageReview||!window.MebiParticleInspection.eligible(S)))S.particleInspection=null;
    if(S.tahminSayfa && (S.screen!=='card'||S.stageReview))S.tahminSayfa=false;
    document.body.dataset.particleInspection=String(!!S.particleInspection);
    // The particle view is a page of its own: the lab is never shown beside it and the 3D scene is not drawn.
    document.body.dataset.particleLab=S.particleInspection?'hidden':'';
    document.body.dataset.lab = labShown() ? 'acik' : 'kapali';
    document.body.dataset.olcumAcik = String(!!S.olcumAcik);
    document.documentElement.toggleAttribute('data-sol-acik', !!S.olcumAcik && S.screen === 'lab');
    var focusedCard = document.activeElement;
    var focusedReagent = focusedCard && focusedCard.matches && focusedCard.matches('.reagent-gallery-card')
      ? focusedCard.getAttribute('data-arg') : null;
    var focusedObservation = focusedCard && focusedCard.getAttribute ? focusedCard.getAttribute('data-observation-control') : null;
    var focusedPrediction = focusedCard && focusedCard.getAttribute ? focusedCard.getAttribute('data-prediction-control') : null;
    var focusedSafety = focusedCard && focusedCard.getAttribute ? focusedCard.getAttribute('data-safety-control') : null;
    var fn = S.stageReview ? stageReviewHTML : SCREENS[S.screen] || screenMenu;
    var oldList = app.querySelector('.prediction-content, .reagent-gallery-grid, .collection-grid, .lab-reagent-list, .observation-dock');
    var listScroll = oldList ? oldList.scrollTop : 0;
    // The scroll is kept only for the same card redrawn: a new card (observation → explanation)
    // opens at its top, not at the old card's scroll.
    function listOwner(list) {
      if (!list) return '';
      var top = list;
      while (top.parentElement && top.parentElement.id !== 'app') top = top.parentElement;
      return top.id || top.tagName + '.' + (top.classList[0] || '');
    }
    var listCard = listOwner(oldList);
    var oldObservationPanel = app.querySelector('#observationPanel');
    var observationScroll = oldObservationPanel ? oldObservationPanel.scrollTop : 0;
    // Work desk: the side panel and task area keep their scroll when the same view is redrawn.
    var masaKey = function(masa) { var yan = masa && masa.querySelector('.masa-yan'); return masa ? masa.getAttribute('data-asama') + '|' + (masa.getAttribute('data-gorunum') || '') + '|' + (yan ? yan.getAttribute('aria-label') : '') : null; };
    var MASA_KAYAN = ['.masa-yan-ic', '.masa-gorev-ic', '.masa-sol', '.acikla-kart-govde'];
    var oldMasa = app.querySelector('.masa'), oldMasaKey = masaKey(oldMasa);
    var masaScroll = oldMasa ? MASA_KAYAN.map(function(sel) { var el = oldMasa.querySelector(sel); return el ? el.scrollTop : 0; }) : null;
    if (S.screen !== 'pool') S.safetyNoticeOpen = false;
    // Moving to another card: keep a copy of the old one so it can fold up under the header band.
    var swapGhost = cardChanged(nextHeaderScreen) ? takeCardGhost(app) : null;
    // Kapanmakta olan güvenlik kartı yeniden çizimde silinmesin: başlık barının altına geri kayarak kapansın.
    // (Sayfadan çıkarılırsa hareketi iptal olur; bu yüzden yerinde bırakılır, gerisi yeniden çizilir.)
    var leavingSafety = app.querySelector(':scope > .experiment-safety-backdrop.is-leaving');
    if (leavingSafety) {
      Array.prototype.slice.call(app.childNodes).forEach(function(n) { if (n !== leavingSafety) app.removeChild(n); });
      leavingSafety.insertAdjacentHTML('beforebegin', fn() + repeatPairDialogHTML() + safetyNoticeDialogHTML());
    } else app.innerHTML = fn() + repeatPairDialogHTML() + safetyNoticeDialogHTML();
    var newList = app.querySelector('.prediction-content, .reagent-gallery-grid, .collection-grid, .lab-reagent-list, .observation-dock');
    if (newList) newList.scrollTop = listOwner(newList) === listCard ? listScroll : 0;
    var newObservationPanel = app.querySelector('#observationPanel');
    if (newObservationPanel) newObservationPanel.scrollTop = observationScroll;
    var newMasa = app.querySelector('.masa');
    if (newMasa && masaScroll && oldMasaKey === masaKey(newMasa)) MASA_KAYAN.forEach(function(sel, i) {
      // Açıkla'nın üstündeki kart yalnız aynı kart yeniden çizilince kaydığı yerde kalır.
      if (sel === '.acikla-kart-govde' && oldMasa.getAttribute('data-kart') !== newMasa.getAttribute('data-kart')) return;
      var el = newMasa.querySelector(sel); if (el) el.scrollTop = masaScroll[i];
    });
    app.dataset.screen = S.stageReview === 'pool' ? 'pool' : S.stageReview ? 'lab' : S.screen;
    if (window.MebiMasa) window.MebiMasa.bagla();
    syncStageHeader();
    playCardSwap(app, swapGhost);
    if (window.MebiExperiment && window.MebiExperiment.dockSafety) window.MebiExperiment.dockSafety();
    placeReportPicker();
    if (window.MebiCardMotion) window.MebiCardMotion.enter('.experiment-safety-card', '.experiment-safety-backdrop');
    if (window.LabScene) window.LabScene.sync(S, dispatch);
    wireInputs();
    paintSaveTransition();
    if (focusedSafety && S.screen === 'lab') {
      var safetyControl = app.querySelector('[data-safety-control="' + focusedSafety + '"]');
      if (safetyControl && !safetyControl.disabled) safetyControl.focus({ preventScroll:true });
    }
    window.MebiExperiment.wire(S);
    wireDragAndDrop();
    if (window.MebiFloatingCards) window.MebiFloatingCards.wire(S);
    if (window.requestAnimationFrame) scheduleStageLayout();
    if (focusedReagent && S.screen === 'pool') {
      var replacementCard = app.querySelector('.reagent-gallery-card[data-arg="' + focusedReagent + '"]');
      if (replacementCard) replacementCard.focus({ preventScroll: true });
    }
    if (focusedObservation && S.screen === 'lab') {
      var observationControl = app.querySelector('[data-observation-control="' + focusedObservation + '"]');
      if (observationControl && !observationControl.disabled) observationControl.focus({ preventScroll:true });
    }
    if (focusedPrediction && S.screen === 'lab') {
      var predictionControl = app.querySelector('[data-prediction-control="' + focusedPrediction + '"]');
      if (predictionControl) predictionControl.focus({ preventScroll:true });
    }
    if (S.screen === 'lab' && S.labStep === 'predict') {
      highlightSettingsGearOnce();
    }

    if (scrollTop !== false) {
      window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
    }
    var repeatDialog = document.getElementById('repeatPairDialog');
    if (repeatDialog && typeof repeatDialog.showModal === 'function') {
      repeatDialog.addEventListener('cancel', function(event) { event.preventDefault(); dispatch('cancelRepeatPair'); });
      repeatDialog.addEventListener('keydown', function(event) {
        if (event.key !== 'Tab') return;
        var buttons = repeatDialog.querySelectorAll('button:not([disabled]):not(.capsule-thumb):not(.capsule-more)');
        var first = buttons[0], last = buttons[buttons.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      });
      repeatDialog.showModal();
    }
    var safetyDialog = document.getElementById('safetyNoticeDialog');
    if (safetyDialog && typeof safetyDialog.showModal === 'function') {
      safetyDialog.addEventListener('cancel', function(event) { event.preventDefault(); dispatch('closeSafetyNotice'); });
      safetyDialog.addEventListener('click', function(event) { if (event.target === safetyDialog) dispatch('closeSafetyNotice'); });
      safetyDialog.addEventListener('keydown', function(event) {
        if (event.key !== 'Tab') return;
        var buttons = safetyDialog.querySelectorAll('button:not([disabled]):not(.capsule-thumb):not(.capsule-more)');
        var first = buttons[0], last = buttons[buttons.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      });
      safetyDialog.showModal();
      var okButton = safetyDialog.querySelector('.safety-sheet-ok');
      if (okButton) okButton.focus({ preventScroll: true });
    }
  }

  function wireInputs() {
    window.MebiPrediction.wireInputs(S);
    window.MebiObservation.wireInputs(S);
    window.MebiExplanation.wire(S);
    window.MebiModel.wire(S);
    if(window.MebiNonReaction)window.MebiNonReaction.wire(S);
    if(window.MebiParticleInspection)window.MebiParticleInspection.wire(S);
    var si = document.getElementById('poolSearchInput');
    if (si) {
      si.addEventListener('input', function() {
        S.searchQuery = si.value;
        render(false);
        var nsi = document.getElementById('poolSearchInput');
        if (nsi) {
          nsi.focus();
          nsi.setSelectionRange(nsi.value.length, nsi.value.length);
        }
      });
    }
  }

  /* ----------------- 7. ETKİLEŞİM DİNLEYİCİLERİ ----------------- */
  document.addEventListener('DOMContentLoaded', function() {
    var app = document.getElementById('app');
    if (app) {
      var learningTouches = window.MebiLearningInputs && window.MebiLearningInputs.wire(app, function(button) {
        dispatch(button.getAttribute('data-action'), button.getAttribute('data-arg'), button);
      });
      app.addEventListener('click', function(e) {
        if (learningTouches && learningTouches.suppressClick(e)) {
          e.preventDefault(); e.stopPropagation(); return;
        }
        var btn = e.target.closest('[data-action]');
        if (!btn) return;
        if (btn.disabled || btn.classList.contains('is-disabled')) return;
        var action = btn.getAttribute('data-action');
        var arg = btn.getAttribute('data-arg');
        dispatch(action, arg, btn);
      });

      if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', scheduleStageLayout, {passive:true});
        window.visualViewport.addEventListener('scroll', scheduleStageLayout, {passive:true});
      }

      // Klavye ile role="button" ve role="checkbox" erişimi (Enter ve Boşluk tuşu)
      app.addEventListener('keydown', function(e) {
        if (e.key === 'Escape' && headerOverlay()) {
          e.preventDefault(); dispatch('toggleStageHeader'); return;
        }
        if (e.key === 'Enter' || e.key === ' ') {
          var btn = e.target.closest('[data-action][role="button"], [data-action][role="checkbox"]');
          if (btn && !btn.disabled && !btn.classList.contains('is-disabled')) {
            e.preventDefault();
            btn.click();
          }
        }
      });

      // Hover sesleri
      app.addEventListener('mouseenter', function(e) {
        var el = e.target.closest('.beaker-card, .observation-chip, .mebi-btn, .mebi-filter-chip');
        if (el && window.MebiAudio) {
          window.MebiAudio.playHover();
        }
      }, true);
    }

    // A folded note opened inside a card ("Unutma" and the like) is brought into view in the
    // card's scroll area, so on a short phone screen the text that opened below is not missed.
    document.addEventListener('toggle', function(e) {
      var note = e.target;
      if (!note || note.tagName !== 'DETAILS' || !note.open || !note.closest('#app')) return;
      window.requestAnimationFrame(function() {
        note.scrollIntoView({ block: 'nearest', behavior: window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      });
    }, true);

    document.addEventListener('click', function(e) {
      if (!S.labSettingsOpen) return;
      var target = e.target;
      if (target && target.closest && target.closest('.lab-settings-wrap')) return;
      S.labSettingsOpen = false;
      render(false);
    });

    // Tam ekran durumu değiştiğinde ayarlar kartındaki anahtarı güncelle
    ['fullscreenchange', 'webkitfullscreenchange', 'mozfullscreenchange', 'MSFullscreenChange'].forEach(function(evt) {
      document.addEventListener(evt, function() {
        var isFs = !!(document.fullscreenElement || document.webkitFullscreenElement || document.mozFullScreenElement || document.msFullscreenElement);
        var btn = document.querySelector('.lab-settings-row[data-action="toggleFullscreen"]');
        if (btn) btn.setAttribute('aria-checked', String(isFs));
      });
    });

    render();
  });

  // Global erişim
  function resizeStageHeader() {
    if (window.requestAnimationFrame) window.requestAnimationFrame(fitStageHeader);
  }
  window.addEventListener('resize',resizeStageHeader);
  // A card that animates open (e.g. the observation card) only lines up with the header band once it stops moving.
  ['transitionend','animationend'].forEach(function(type) {
    document.addEventListener(type, function(e) {
      var t = e.target;
      if (t && t.parentElement && t.parentElement.id === 'app' && t.id !== 'mebiStageHeader' && t.id !== 'mebiHeaderRecall') scheduleStageLayout();
    }, true);
  });
  // The observation card switches between strip and card without a render; re-attach it at once
  // so the strip never shows a frame at its old free-standing spot.
  window.addEventListener('mebi:observation-layout', function() { syncStageHeader(); });
  if (window.visualViewport) window.visualViewport.addEventListener('resize',resizeStageHeader);
  // Phone browsers scroll the whole page to bring a text box above the keyboard and may leave it
  // there once the keyboard closes; every stage is laid out in a fixed screen, so put it back.
  function typingNow() { var el = document.activeElement; return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)); }
  function restorePageScroll() {
    if (typingNow() || S.screen === 'menu') return;
    if (window.scrollX || window.scrollY) window.scrollTo(0, 0);
  }
  // While typing on a phone, the cards are pinned to the screen but the keyboard covers its lower
  // part: the card holding the text box (e.g. the temperature reading) is lifted just enough to keep
  // the box above the keyboard, and put back when typing ends.
  var liftedCard = null, liftFrame = 0;
  function fixedHost(el) {
    for (var node = el; node && node !== document.body; node = node.parentElement) if (window.getComputedStyle(node).position === 'fixed') return node;
    return null;
  }
  function liftForKeyboard() {
    liftFrame = 0;
    var vv = window.visualViewport, field = document.activeElement;
    // Only while an on-screen keyboard is open (the visible area is clearly shorter than the page).
    // (iOS keeps the layout height in clientHeight; innerHeight may follow the visible area.)
    var keyboard = vv && vv.height < Math.max(window.innerHeight, document.documentElement.clientHeight) - 80;
    var host = keyboard && typingNow() && field.closest && field.closest('#app') ? fixedHost(field) : null;
    if (liftedCard && liftedCard !== host) { liftedCard.style.removeProperty('translate'); liftedCard = null; }
    if (!host) return;
    host.style.removeProperty('translate');
    // A tall text box only needs its first lines in view (the caret starts there). Safari may also
    // scroll the visible area down to the bottom of the page, past the box: then the card comes
    // down instead (a negative shift).
    var r = field.getBoundingClientRect(), top = vv.offsetTop + 8, bottom = vv.offsetTop + vv.height - 10, shift = 0;
    var need = Math.min(r.bottom, r.top + 64);
    if (need > bottom) shift = need - bottom;
    if (r.top - shift < top) shift = r.top - top;
    if (Math.abs(shift) > 1) { host.style.setProperty('translate', '0 ' + (-Math.round(shift)) + 'px'); liftedCard = host; }
  }
  function scheduleLift() { if (!liftFrame) liftFrame = window.requestAnimationFrame(liftForKeyboard); }
  document.addEventListener('focusin', function() { window.setTimeout(scheduleLift, 60); }, true);
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', scheduleLift);
    window.visualViewport.addEventListener('scroll', scheduleLift);
  }
  document.addEventListener('focusout', function() { window.setTimeout(scheduleLift, 120); }, true);
  document.addEventListener('focusout', function() { window.setTimeout(restorePageScroll, 120); }, true);
  window.addEventListener('scroll', function() { window.setTimeout(restorePageScroll, 0); }, {passive:true});
  if (window.visualViewport) window.visualViewport.addEventListener('resize', function() { window.setTimeout(restorePageScroll, 120); });
  window.TepkimeArenasi = {
    get state() { return S; },
    dispatch: dispatch,
    render: render
  };

})(window);
