/* Observation card in the lab: a strip that invites (never opens by itself) and, on wide
 * screens, a side panel that keeps the beakers in view.
 *  - Strip: shows whether the mixture is still changing ("Değişim sürüyor…") or has come to
 *    rest ("Değişim durdu"); only then does it glow briefly. The student opens the card.
 *  - Side panel: on wide screens the opened card docks at the right, the live data card stays
 *    on the left and the camera reframes the beakers in between (lab-scene.js refreshLayout). */
(function(window) {
  'use strict';
  var current = null, effects = [], pollTimer = null, resizeWired = false;
  var POLL_MS = 400, SLOW_MS = 45000, PULSE_MS = 5600;
  var SIDE_QUERY = '(min-width: 1100px) and (min-height: 600px)';
  function cleanup() {
    effects.forEach(function(effect) { effect.animation.cancel(); if (effect.ghost) effect.ghost.remove(); });
    effects = [];
  }
  function inLab(labState) {
    return !!labState && labState.screen === 'lab' && labState.labStep === 'observed' && !labState.stageReview && !labState.particleInspection && !labState.explanationReview;
  }
  // The opened card is centred over the lab on every screen, like the prediction card (teacher
  // request); the docked side panel is kept behind this switch should it be wanted again.
  var SIDE_PANEL = false;
  function sideMode(labState) {
    return SIDE_PANEL && inLab(labState) && !!window.matchMedia && window.matchMedia(SIDE_QUERY).matches;
  }
  function stopPoll() {
    if (pollTimer !== null) window.clearTimeout(pollTimer);
    pollTimer = null;
  }
  // running → (after a long wait) slow → ready. "ready" sticks for the attempt.
  function reactionPhase(state) {
    if (state.ready) return 'ready';
    var scene = window.LabScene, status = scene && scene.available && scene.reactionStatus ? scene.reactionStatus() : { settled: true };
    if (status.settled) { state.ready = true; return 'ready'; }
    if (!state.observedAt) state.observedAt = Date.now();
    return Date.now() - state.observedAt >= SLOW_MS ? 'slow' : 'running';
  }
  // Neutral wording: the strip must not tell the student whether (or how) the pair reacted;
  // that is what the observation is for.
  function statusText(phase) {
    if (phase === 'ready') return 'Değişim durdu';
    if (phase === 'slow') return 'Yavaş değişim sürüyor';
    return 'Değişim sürüyor…';
  }
  function syncStatus(card, state, labState) {
    var chip = card.querySelector('.observation-status');
    if (!state.collapsed || !inLab(labState)) {
      stopPoll();
      if (chip) chip.remove();
      card.classList.remove('is-attention-pulse');
      return;
    }
    var phase = reactionPhase(state);
    if (!chip) {
      card.insertAdjacentHTML('beforeend', '<span class="observation-status" role="status" aria-live="polite"></span>');
      chip = card.querySelector('.observation-status');
    }
    if (chip.getAttribute('data-phase') !== phase) {
      chip.setAttribute('data-phase', phase);
      chip.innerHTML = '<span class="observation-status-dot" aria-hidden="true"></span>' + statusText(phase);
      chip.title = phase === 'ready' ? 'Karışım artık değişmiyor; gözlem kartını açıp gördüklerini kaydedebilirsin.' : phase === 'slow' ? 'Bu değişim yavaş ilerliyor. İstediğin zaman gözlem kartını açabilirsin.' : 'Karışım hâlâ değişiyor. İzlemeye devam et; hazır olduğunda kartı aç.';
    }
    // The invitation glow plays a few times once the mixture has come to rest.
    if (phase === 'ready' && !state.readyAt) state.readyAt = Date.now();
    card.classList.toggle('is-attention-pulse', phase === 'ready' && !!labState.benchAttention && Date.now() - state.readyAt < PULSE_MS);
    if (phase === 'ready') { stopPoll(); return; }
    if (pollTimer === null) pollTimer = window.setTimeout(function() {
      pollTimer = null;
      var liveCard = document.querySelector('#app #observationCard');
      if (current !== state || !liveCard) return;
      syncStatus(liveCard, state, window.TepkimeArenasi ? window.TepkimeArenasi.state : labState);
    }, POLL_MS);
  }
  function apply(card, state, labState) {
    var side = !state.collapsed && sideMode(labState);
    card.classList.toggle('is-collapsed', state.collapsed);
    card.classList.toggle('is-side', side);
    syncStatus(card, state, labState);
    var button = card.querySelector('.observation-peek-toggle');
    if (button) {
      // One button, one size: only the icon and the label change (css/header-shell.css).
      var label = state.collapsed ? 'Gözlem kartını aç' : side ? 'Kartı küçült' : 'Deneyi gözle';
      // Rewritten only on a real change, so the label's short fade-in runs once per switch.
      if (button.getAttribute('data-label') !== label) {
        button.setAttribute('data-label', label);
        button.innerHTML = window.MebiSVG.icon(state.collapsed ? 'down' : 'eye') + '<span>' + label + '</span>';
      }
      button.setAttribute('aria-expanded', String(!state.collapsed));
      button.title = state.collapsed ? 'Deney gözlem kartını aç' : 'Kartı şerit hâline getir ve deneyi gözle';
      if (state.collapsed) {
        button.setAttribute('data-action', 'openObservationCard');
      } else {
        button.removeAttribute('data-action');
      }
      // The strip reserves room for the hanging toggle (css/header-shell.css).
      if (button.offsetWidth) card.style.setProperty('--peek-w', button.offsetWidth + 'px');
    }
    // The live data card stays beside the strip and beside the side panel.
    var dock = document.querySelector('#app .observation-live-dock');
    if (!state.collapsed && !side) { if (dock) dock.remove(); }
    else {
      if (!dock) {
        dock = document.createElement('aside'); dock.id='benchDock'; dock.className='bench-dock observation-live-dock';
        dock.setAttribute('aria-label','Deneyin anlık verileri');
        dock.innerHTML = window.MebiExperiment.cardHTML(labState);
        card.parentNode.appendChild(dock);
      }
      window.MebiExperiment.paint(labState);
    }
    // Hang the strip / card under the header band right away (js/app.js attachHeaderBand).
    try { window.dispatchEvent(new Event('mebi:observation-layout')); } catch (e) {}
    if (window.LabScene && window.LabScene.refreshLayout) window.LabScene.refreshLayout();
  }
  // Motion: the strip comes down from under the header band, and grows downward into the card
  // (and back up into the strip). The card is clipped from the bottom, so its top stays put.
  var MOTION_MS = 380, MOTION_EASE = 'cubic-bezier(.22,.8,.24,1)';
  function motionOK(card) {
    return !!card.animate && !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  function radius(card) { var r = getComputedStyle(card).borderBottomLeftRadius || '0px'; return ' round 0 0 ' + r + ' ' + r; }
  function clipTo(height, card) { return 'inset(0 0 ' + Math.max(0, card.getBoundingClientRect().height - height) + 'px 0' + radius(card) + ')'; }
  function slideIn(card) {
    if (!motionOK(card)) return;
    var motion = card.animate([
      // `translate` (not `transform`, which the strip pins with !important) moves it.
      { translate: '0 -100%', clipPath: 'inset(100% 0 0 0)' },
      { translate: '0 0', clipPath: 'inset(0 0 0 0' + radius(card) + ')' }
    ], { duration: MOTION_MS, easing: MOTION_EASE });
    effects.push({ animation: motion });
  }
  function toggle(card, state, labState) {
    cleanup();
    var content = card.querySelector('.prediction-content');
    var opening = state.collapsed;
    var finish = function() {
      if (!opening) state.scroll = content ? content.scrollTop : 0;
      var stripHeight = opening && card.getBoundingClientRect ? card.getBoundingClientRect().height : 0;
      state.collapsed = !opening;
      if (opening && labState) labState.benchAttention = false;
      apply(card, state, labState);
      if (opening && content) content.scrollTop = state.scroll || 0;
      if (opening) state.stripHeight = stripHeight;
      if (opening && motionOK(card) && stripHeight) {
        var grow = card.animate([{ clipPath: clipTo(stripHeight, card) }, { clipPath: 'inset(0 0 0 0' + radius(card) + ')' }], { duration: MOTION_MS, easing: MOTION_EASE });
        effects.push({ animation: grow });
      }
      var btn = card.querySelector('.observation-peek-toggle');
      if (btn) btn.focus({ preventScroll: true });
    };
    if (!opening && motionOK(card)) {
      // Shrink the open card up to the strip's height first, then switch to the strip.
      var shrink = card.animate([{ clipPath: 'inset(0 0 0 0' + radius(card) + ')' }, { clipPath: clipTo(state.stripHeight || 48, card) }], { duration: MOTION_MS, easing: MOTION_EASE, fill: 'forwards' });
      effects.push({ animation: shrink });
      // Marks the card as moving (the same flag the browser checks wait on).
      card.setAttribute('data-floating-ghost', 'shrink');
      var done = false, end = function() { if (done) return; done = true; card.removeAttribute('data-floating-ghost'); finish(); shrink.cancel(); };
      shrink.onfinish = end; shrink.oncancel = function() { if (!done) { done = true; card.removeAttribute('data-floating-ghost'); } };
      return;
    }
    finish();
  }
  function wireResize() {
    if (resizeWired || !window.addEventListener) return;
    resizeWired = true;
    window.addEventListener('resize', function() {
      var card = document.querySelector('#app #observationCard');
      if (current && card && !current.collapsed) apply(card, current, window.TepkimeArenasi ? window.TepkimeArenasi.state : null);
    });
  }
  function wire(labState) {
    cleanup();
    wireResize();
    if (labState.screen==='pool' || labState.screen==='menu') { stopPoll(); current=null; }
    var card=document.querySelector('#app #observationCard');
    if (!card) { stopPoll(); return; }
    var identity=labState.observation.attemptId;
    var fresh = !current || current.identity!==identity;
    if (fresh) { stopPoll(); current={identity:identity,collapsed:true,scroll:0,observedAt:0,ready:false,stripHeight:0}; }
    var state=current;
    card.classList.add('floating-card-enabled');
    var btn = card.querySelector('.observation-peek-toggle');
    if (!btn) {
      card.insertAdjacentHTML('afterbegin','<button type="button" class="observation-peek-toggle" data-observation-control="peek" aria-controls="observationPanel"></button>');
      btn = card.querySelector('.observation-peek-toggle');
      btn.addEventListener('click',function(event) {
        event.stopPropagation();
        if (state.collapsed && labState) labState.benchAttention = false;
        toggle(card,state,labState);
      });
    }
    apply(card,state,labState);
    // The strip arrives once per attempt, sliding down from under the header band.
    if (fresh && state.collapsed && inLab(labState)) slideIn(card);
  }
  function expand(labState) {
    if (current && current.collapsed) {
      current.collapsed = false;
      if (labState) labState.benchAttention = false;
      var card = document.querySelector('#app #observationCard');
      if (card) {
        card.classList.remove('is-attention-pulse');
        apply(card, current, labState || (window.TepkimeArenasi ? window.TepkimeArenasi.state : null));
      }
    }
  }
  function collapse(labState) {
    if (current && !current.collapsed) {
      current.collapsed = true;
      var card = document.querySelector('#app #observationCard');
      if (card) {
        apply(card, current, labState || (window.TepkimeArenasi ? window.TepkimeArenasi.state : null));
      }
    }
  }
  function isCollapsed() {
    return current ? !!current.collapsed : false;
  }
  function isSide() {
    var card = document.querySelector('#app #observationCard');
    return !!(card && card.classList.contains('is-side'));
  }
  window.MebiFloatingCards={wire:wire, expand:expand, collapse:collapse, isCollapsed:isCollapsed, isSide:isSide};
})(window);
