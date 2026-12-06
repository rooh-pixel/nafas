/**
 * mobile.js — Phone feel (Mobile Phase M1).
 *
 * Purely additive and read-only toward the experience: it only LISTENS to the
 * documented `ugh:*` events (docs/05-INTEGRATION-CONTRACT.md) and never calls
 * the state machine or touches the DOM structure.
 *
 *  - Haptics (Vibration API; silently absent on iOS Safari / desktop).
 *    Skipped when the user prefers reduced motion.
 *
 * (The status-bar `theme-color` per scene is owned by js/grade.js.)
 *
 * Safe to remove: delete this file, css/mobile.css and their two tags in index.html.
 */
(function () {
  "use strict";

  var reduce = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  var canVibrate = typeof navigator.vibrate === "function";

  function buzz(pattern) {
    if (!canVibrate || (reduce && reduce.matches)) return;
    try {
      navigator.vibrate(pattern);
    } catch (err) {
      /* haptics are optional */
    }
  }

  window.addEventListener("ugh:rejection-step", function (e) {
    var step = (e.detail && Number(e.detail.step)) || 1;
    // Each refusal "hits" a little harder; the fifth is a double knock.
    buzz(step >= 5 ? [35, 50, 35] : 10 + step * 6);
  });

  window.addEventListener("ugh:forgiven", function () {
    buzz([30, 70, 30, 70, 140]);
  });

  window.addEventListener("ugh:instagram-reveal", function () {
    buzz(14);
  });
})();
