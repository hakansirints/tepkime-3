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
      var label = state.collapsed ? 'Deney Gözlem Kartını Aç' : side ? 'Kartı küçült' : 'Deneyi gözle';
      button.innerHTML = window.MebiSVG.icon(state.collapsed ? 'down' : 'eye') + '<span>' + label + '</span>';
      button.setAttribute('aria-expanded', String(!state.collapsed));
      button.title = state.collapsed ? 'Deney gözlem kartını aç' : 'Kartı şerit hâline getir ve deneyi gözle';
      if (state.collapsed) {
        button.setAttribute('data-action', 'openObservationCard');
      } else {
        button.removeAttribute('data-action');
      }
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
    if (window.LabScene && window.LabScene.refreshLayout) window.LabScene.refreshLayout();
  }
  function toggle(card, state, labState) {
    cleanup();
    var content = card.querySelector('.prediction-content');
    if (!state.collapsed) state.scroll = content ? content.scrollTop : 0;
    state.collapsed = !state.collapsed;
    if (!state.collapsed && labState) {
      labState.benchAttention = false;
    }
    apply(card, state, labState);
    if (!state.collapsed && content) content.scrollTop = state.scroll || 0;
    if (card.animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      var opacity = Number(getComputedStyle(card).opacity);
      var motion = card.animate([{opacity:opacity*.65},{opacity:opacity}],{duration:160,easing:'ease-out'});
      effects.push({animation:motion});
    }
    var btn = card.querySelector('.observation-peek-toggle');
    if (btn) btn.focus({preventScroll:true});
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
    if (!current || current.identity!==identity) { stopPoll(); current={identity:identity,collapsed:true,scroll:0,observedAt:0,ready:false}; }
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
