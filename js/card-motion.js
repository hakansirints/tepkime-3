/* Centred cards (safety protocol, prediction/observation comparison) move like the other cards:
 * they come down out of their own top edge when they open and fold back up when they close. */
(function(window) {
  'use strict';
  var MS = 340, EASE = 'cubic-bezier(.22,.8,.24,1)', present = {};
  function ok(el) {
    // Automated checks (navigator.webdriver) see the card at once, as with the card swap.
    return !!(el && el.animate && !navigator.webdriver && !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches));
  }
  function round(el) { return ' round ' + (window.getComputedStyle(el).borderTopLeftRadius || '0px'); }
  function slideIn(el, backdrop) {
    if (!ok(el)) return;
    el.animate([
      { translate: '0 -100%', clipPath: 'inset(100% 0 0 0)' },
      { translate: '0 0', clipPath: 'inset(0 0 0 0' + round(el) + ')' }
    ], { duration: MS, easing: EASE });
    if (backdrop && backdrop.animate) backdrop.animate([{ opacity: 0 }, { opacity: 1 }], { duration: MS * .7, easing: 'ease-out' });
  }
  function slideOut(el, done, backdrop) {
    var finished = false, end = function() { if (finished) return; finished = true; done(); };
    if (!ok(el)) { end(); return; }
    el.style.pointerEvents = 'none';
    if (backdrop) backdrop.style.pointerEvents = 'none';
    var motion = el.animate([
      { translate: '0 0', clipPath: 'inset(0 0 0 0' + round(el) + ')' },
      { translate: '0 -100%', clipPath: 'inset(100% 0 0 0)' }
    ], { duration: MS, easing: EASE, fill: 'forwards' });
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
