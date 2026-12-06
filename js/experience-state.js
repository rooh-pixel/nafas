/**
 * experience-state.js — The apology state machine.
 *
 * Owns ONLY logic: which state we are in, which message is current, button
 * scale values, and which `ugh:*` events fire. It never touches animation
 * libraries. The view layer (app.js) subscribes and renders.
 *
 * States (docs/04-INTERACTION-STATE-MACHINE.md):
 *   intro -> evidence -> forgiveness_intro -> forgiveness_question
 *   forgiveness_question -> rejection_1..rejection_5 -> forgiven
 *   forgiven -> instagram_reveal
 *   rejection_5 -> free_choice (escape hatch, no trap)
 */
(function () {
  "use strict";

  if (window.UghExperience) return;

  var Messages = {
    opener: "دیشب سرد شدم و اشتباه من بود، بهونه‌ای هم ندارم. قول می‌دم دفعه‌ی بعد که دلم ریخت، قطع نکنم و کنارت بمونم. 💛",
    question: "نفس، پیشنهادم اینه: آشتی؟ هر جریمه‌ای بدی قبوله، فقط قهر نه 😌",

    // The five rejection lines, in the exact order of the storyboard.
    rejections: [
      "اوه، هنوز نه؟ باشه، پرونده رو باز نگه می‌دارم 😌",
      "پیشنهاد ویژه: یه بغل بلند + هرچی خوراکی دلت خواست 🍫",
      "نفس، من خودم گفتم جریمه‌م کن. فقط قهر نه 🥺",
      "نفس، تو آخرش منو حامله می‌کنی! 🤰😂 این‌همه ناز دیگه چیه؟",
      "باشه، دکمه‌ی «نه» رو بازنشسته کردم 😌\nهر وقت دلت خواست بگو آره. من همین‌جام."
    ],

    // Mood key per rejection step — consumed by the view for colour/tension.
    rejectionMoods: ["tease", "plea", "wounded", "plea", "drama"]
  };

  // Scale progression. Bounded so both buttons stay comfortable to tap.
  var SCALE = {
    yesStart: 1,
    yesStep: 0.085,
    yesMax: 1.3,
    noStart: 1,
    noStep: 0.075,
    noMin: 0.74
  };

  var STATES = {
    INTRO: "intro",
    EVIDENCE: "evidence",
    FORGIVENESS_INTRO: "forgiveness_intro",
    FORGIVENESS_QUESTION: "forgiveness_question",
    REJECTION_1: "rejection_1",
    REJECTION_2: "rejection_2",
    REJECTION_3: "rejection_3",
    REJECTION_4: "rejection_4",
    REJECTION_5: "rejection_5",
    FREE_CHOICE: "free_choice",
    FORGIVEN: "forgiven",
    INSTAGRAM_REVEAL: "instagram_reveal"
  };

  function clamp(v, min, max) {
    return Math.min(max, Math.max(min, v));
  }

  function createExperience(options) {
    var opts = options || {};
    var bus = window.UghEvents;
    var listeners = [];
    var locked = false; // guards against double clicks / races

    var state = {
      current: STATES.INTRO,
      rejectionStep: 0, // 0 = question not yet rejected
      yesScale: SCALE.yesStart,
      noScale: SCALE.noStart,
      forgiven: false,
      finished: false,
      lastScene: null
    };

    function emit(event, payload) {
      listeners.slice().forEach(function (fn) {
        try {
          fn(event, payload, snapshot());
        } catch (err) {
          if (window.console && console.error) console.error("[ugh:state]", err);
        }
      });
    }

    function snapshot() {
      return {
        current: state.current,
        rejectionStep: state.rejectionStep,
        yesScale: state.yesScale,
        noScale: state.noScale,
        forgiven: state.forgiven,
        finished: state.finished,
        lastScene: state.lastScene
      };
    }

    function setState(next, payload) {
      state.current = next;
      emit("state", Object.assign({ from: next }, payload || {}));
    }

    function sceneFor(nextState) {
      if (
        nextState === STATES.FORGIVEN ||
        nextState === STATES.INSTAGRAM_REVEAL
      ) {
        return bus.SCENES.INSTAGRAM;
      }
      if (
        nextState === STATES.FORGIVENESS_INTRO ||
        nextState === STATES.FORGIVENESS_QUESTION ||
        nextState.indexOf("rejection_") === 0 ||
        nextState === STATES.FREE_CHOICE
      ) {
        return bus.SCENES.FORGIVENESS;
      }
      if (nextState === STATES.EVIDENCE) return bus.SCENES.EVIDENCE;
      return bus.SCENES.INTRO;
    }

    function announceScene(nextState, extra) {
      var scene = sceneFor(nextState);
      if (state.lastScene === scene) return scene;
      state.lastScene = scene;
      // Contract event: exactly { scene }
      if (bus) bus.sceneChange(scene);
      // Extra DOM event for the local view layer (act-level transition)
      emit("scene", Object.assign({ scene: scene }, extra || {}));
      return scene;
    }

    function updateScales() {
      state.yesScale = clamp(
        state.yesScale + SCALE.yesStep,
        SCALE.yesStart,
        SCALE.yesMax
      );
      state.noScale = clamp(
        state.noScale - SCALE.noStep,
        SCALE.noMin,
        SCALE.noStart
      );
    }

    var api = {
      STATES: STATES,
      Messages: Messages,

      getState: snapshot,

      isLocked: function () { return locked; },

      subscribe: function (fn) {
        if (typeof fn !== "function") return function () {};
        listeners.push(fn);
        // Immediate sync so the view starts in the right state.
        try { fn("state", { from: state.current }, snapshot()); } catch (e) {}
        return function () {
          listeners = listeners.filter(function (l) { return l !== fn; });
        };
      },

      /** Lock the machine while an async transition runs. */
      lock: function () { locked = true; emit("busy", { busy: true }, snapshot()); },
      unlock: function () { locked = false; emit("busy", { busy: false }, snapshot()); },

      /** Intro -> evidence. */
      goToEvidence: function () {
        if (state.current !== STATES.INTRO) return false;
        setState(STATES.EVIDENCE);
        announceScene(STATES.EVIDENCE);
        return true;
      },

      /**
       * Enter forgiveness from either earlier scene. Supports direct scroll
       * and deep-link entry so the state machine cannot remain stuck at intro.
       */
      goToForgiveness: function () {
        if (state.forgiven || state.rejectionStep > 0) return false;
        if (state.current === STATES.FORGIVENESS_INTRO ||
            state.current === STATES.FORGIVENESS_QUESTION) return true;
        if (state.current === STATES.INTRO) {
          setState(STATES.EVIDENCE, { directNavigation: true });
          announceScene(STATES.EVIDENCE);
        }
        if (state.current !== STATES.EVIDENCE) return false;
        setState(STATES.FORGIVENESS_INTRO, { directNavigation: true });
        announceScene(STATES.FORGIVENESS_INTRO);
        return true;
      },

      /** Forgiveness intro -> question (second typed line). */
      askQuestion: function () {
        if (state.current !== STATES.FORGIVENESS_INTRO) return false;
        setState(STATES.FORGIVENESS_QUESTION);
        return true;
      },

      /**
       * "No" clicked. Returns the step that was advanced, or 0 when the
       * machine refused (locked, already forgiven, or already at the end).
       */
      reject: function () {
        if (locked) return 0;
        if (state.forgiven) return 0;
        if (
          state.current !== STATES.FORGIVENESS_QUESTION &&
          state.current.indexOf("rejection_") !== 0
        ) {
          return 0;
        }
        if (state.rejectionStep >= Messages.rejections.length) return 0;

        state.rejectionStep += 1;
        updateScales();
        var step = state.rejectionStep;
        setState("rejection_" + step);

        // Contract event: { step, total }
        if (bus) bus.rejectionStep(step);

        emit("rejection", {
          step: step,
          total: Messages.rejections.length,
          message: Messages.rejections[step - 1],
          mood: Messages.rejectionMoods[step - 1] || "tease",
          yesScale: state.yesScale,
          noScale: state.noScale,
          last: step >= Messages.rejections.length
        });

        return step;
      },

      /** After the fifth rejection: no button is retired, visitor gets a choice. */
      openFreeChoice: function () {
        if (state.current !== STATES.REJECTION_5) return false;
        setState(STATES.FREE_CHOICE);
        emit("freeChoice", {}, snapshot());
        return true;
      },

      /** "Yes" clicked — from any question/rejection state. */
      forgive: function () {
        if (locked) return false;
        if (state.forgiven) return false;
        if (
          state.current !== STATES.FORGIVENESS_QUESTION &&
          state.current !== STATES.FORGIVENESS_INTRO &&
          state.current !== STATES.FREE_CHOICE &&
          state.current.indexOf("rejection_") !== 0
        ) {
          return false;
        }
        state.forgiven = true;
        setState(STATES.FORGIVEN);
        if (bus) bus.forgiven();
        // `forgiven` is an internal milestone inside the forgiveness act, so the
        // scene-change contract only moves to `instagram` once the phone is up.
        emit("forgiven", {}, snapshot());
        return true;
      },

      /** Success transition finished -> phone reveal. */
      revealInstagram: function () {
        if (state.current !== STATES.FORGIVEN) return false;
        setState(STATES.INSTAGRAM_REVEAL);
        if (bus) bus.instagramReveal();
        announceScene(STATES.INSTAGRAM_REVEAL);
        emit("instagram", {}, snapshot());
        return true;
      },

      /** Restart everything, including the rejection counter and scales. */
      reset: function () {
        locked = false;
        state.current = STATES.INTRO;
        state.rejectionStep = 0;
        state.yesScale = SCALE.yesStart;
        state.noScale = SCALE.noStart;
        state.forgiven = false;
        state.finished = false;
        state.lastScene = null;
        if (bus && typeof bus.reset === "function") bus.reset();
        announceScene(STATES.INTRO, { reset: true });
        setState(STATES.INTRO, { reset: true });
        emit("reset", {}, snapshot());
        return true;
      }
    };

    // Opening event, per contract: { scene: "intro" }
    announceScene(STATES.INTRO);

    return api;
  }

  window.UghExperience = { create: createExperience, Messages: Messages };
})();
