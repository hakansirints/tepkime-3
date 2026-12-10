/* Centred cards (safety protocol, prediction/observation comparison) move like the other cards:
 * a short fade with a small drop when they open, and a fade with a small lift when they close
 * (a fold under the top edge left a shrinking strip in the middle of the screen). */
(function(window) {
  'use strict';
  var MS = 340, EASE = 'cubic-bezier(.22,.8,.24,1)', present = {};
  function ok(el) {
    // Automated checks (navigator.webdriver) see the card at once, as with the card swap.
    return !!(el && el.animate && !navigator.webdriver && !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches));
  }
  function slideIn(el, backdrop) {
    if (!ok(el)) return;
    el.animate([
      { opacity: 0, translate: '0 -10px' },
      { opacity: 1, translate: '0 0' }
    ], { duration: MS, easing: EASE });
    if (backdrop && backdrop.animate) backdrop.animate([{ opacity: 0 }, { opacity: 1 }], { duration: MS * .7, easing: 'ease-out' });
  }
  function slideOut(el, done, backdrop) {
    var finished = false, end = function() { if (finished) return; finished = true; done(); };
    if (!ok(el)) { end(); return; }
    el.style.pointerEvents = 'none';
    if (backdrop) backdrop.style.pointerEvents = 'none';
    var motion = el.animate([
      { opacity: 1, translate: '0 0' },
      { opacity: 0, translate: '0 -10px' }
    ], { duration: MS * .6, easing: 'ease-in', fill: 'forwards' });
    if (backdrop && backdrop.animate) backdrop.animate([{ opacity: 1 }, { opacity: 0 }], { duration: MS, easing: 'ease-in', fill: 'forwards' });
    motion.onfinish = end; motion.oncancel = end;
    window.setTimeout(end, MS + 300);
  }
  // Plays the entrance once each time the card appears (a re-render of an open card stays still).
  function enter(selector, backdropSelector) {
    var el = document.querySelector(selector);
    if (el && !present[selector]) slideIn(el, backdropSelector ? el.closest(backdropSelector) : null);
    present[selector] = !!el;
  }
  window.MebiCardMotion = { slideIn: slideIn, slideOut: slideOut, enter: enter };
})(window);
