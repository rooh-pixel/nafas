/**
 * event-bus.js — Integration boundary with the 3D layer.
 *
 * Contract: docs/05-INTEGRATION-CONTRACT.md
 * This file is the ONLY place that dispatches `ugh:*` events. The 3D layer
 * listens to them; the experience logic never reads anything back from 3D.
 *
 * Exposed as `window.UghEvents` (read-only helper, safe to call twice).
 */
(function () {
  "use strict";

  if (window.UghEvents) return;

  /** Allowed scene ids, per the contract. */
  var SCENES = {
    INTRO: "intro",
    EVIDENCE: "evidence",
    FORGIVENESS: "forgiveness",
    SUCCESS: "success",
    INSTAGRAM: "instagram"
  };

  var REJECTION_TOTAL = 5;

  function emit(name, detail) {
    try {
      window.dispatchEvent(
        new CustomEvent(name, {
          detail: detail || {},
          bubbles: false,
          cancelable: false
        })
      );
    } catch (err) {
      // CustomEvent is unavailable only in ancient browsers; the DOM
      // experience must keep working regardless.
      if (window.console && console.warn) {
        console.warn("[ugh] could not dispatch", name, err);
      }
    }
  }

  var api = {
    SCENES: SCENES,
    REJECTION_TOTAL: REJECTION_TOTAL,

    sceneChange: function (scene) {
      emit("ugh:scene-change", { scene: scene });
    },

    rejectionStep: function (step) {
      var safeStep = Math.max(1, Math.min(REJECTION_TOTAL, Number(step) || 1));
      emit("ugh:rejection-step", { step: safeStep, total: REJECTION_TOTAL });
    },

    forgiven: function () {
      emit("ugh:forgiven", {});
    },

    instagramReveal: function () {
      emit("ugh:instagram-reveal", {});
    },

    /**
     * Reset helper. Not part of the required contract; emitted only when the
     * visitor replays the mission, so the 3D layer can return to its opening
     * camera/environment. Listeners that ignore it are unaffected.
     */
    reset: function () {
      emit("ugh:reset", {});
    }
  };

  Object.freeze(api);
  window.UghEvents = api;
})();
