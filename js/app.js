/**
 * app.js — View layer. Wires the state machine to the DOM.
 *
 * Responsibilities:
 *  - render typed copy with the single shared typewriter
 *  - render button scales, meters, mood, escape hatch
 *  - move between acts (scroll) and run the success transition
 *  - guard against rapid clicks (the machine locks during a transition)
 *
 * No 3D here. All integration events come from experience-state.js /
 * event-bus.js and are never required by this file.
 */
(function () {
  "use strict";

  var root = document.getElementById("experience-root");
  if (!root || !window.UghExperience) return;

  var el = {
    root: root,
    scenes: {
      intro: document.getElementById("scene-intro"),
      evidence: document.getElementById("scene-evidence"),
      forgiveness: document.getElementById("scene-forgiveness"),
      instagram: document.getElementById("scene-instagram")
    },
    protocol: document.getElementById("experience-ui"),
    protocolStep: document.getElementById("protocol-step"),
    meters: document.getElementById("protocol-meters"),
    typewriter: document.getElementById("typewriter"),
    typewriterText: document.getElementById("typewriter-text"),
    caret: document.querySelector(".typewriter__caret"),
    yes: document.getElementById("choice-yes"),
    no: document.getElementById("choice-no"),
    hint: document.getElementById("protocol-hint"),
    escape: document.getElementById("protocol-escape"),
    restart: document.getElementById("choice-restart"),
    replay: document.getElementById("replay-link"),
    phone: document.querySelector(".phone-stage"),
    phoneFallback: document.getElementById("phone-fallback"),
    skipLink: document.querySelector("[data-skip-forgiveness]")
  };

  var state = window.UghExperience.create();
  var Messages = state.Messages;
  var reduced = window.UghAnimations && window.UghAnimations.isReduced
    ? window.UghAnimations.isReduced()
    : false;

  var typer = window.UghTypewriter.create({
    element: el.typewriterText,
    caret: el.caret,
    speed: reduced ? 0 : 40,
    eraseSpeed: reduced ? 0 : 18,
    startDelay: reduced ? 0 : 340,
    eraseDelay: 0,
    settleDelay: reduced ? 0 : 200
  });

  /* ------------------------------------------------------------------
     Small helpers
     ------------------------------------------------------------------ */

  function setVar(name, value) {
    document.documentElement.style.setProperty(name, value);
  }

  function updateMeters(step) {
    if (!el.meters) return;
    var bars = el.meters.querySelectorAll(".protocol__meter");
    Array.prototype.forEach.call(bars, function (bar, i) {
      bar.classList.toggle("is-on", i < step);
    });
    if (el.protocolStep) {
      el.protocolStep.textContent =
        String(step).padStart(2, "0") + " / " +
        String(Messages.rejections.length).padStart(2, "0");
    }
  }

  function setMood(mood) {
    if (el.protocol) el.protocol.setAttribute("data-mood", mood || "neutral");
    var tension = { neutral: 0, tease: 0.3, plea: 0.55, wounded: 0.8, drama: 1 }[mood] || 0;
    setVar("--mood-tension", String(tension));
    setVar("--mood-alert", mood === "wounded" || mood === "drama" ? "1" : "0");
  }

  function applyScales(yes, no) {
    setVar("--yes-scale", String(yes));
    setVar("--no-scale", String(no));
  }

  function scrollToScene(name, instant) {
    var target = el.scenes[name];
    if (!target) return;
    var behavior = instant || reduced ? "auto" : "smooth";
    try {
      target.scrollIntoView({ behavior: behavior, block: "start" });
    } catch (e) {
      target.scrollIntoView();
    }
  }

  function setInteractive(enabled) {
    [el.yes, el.no].forEach(function (btn) {
      if (!btn) return;
      btn.setAttribute("aria-disabled", enabled ? "false" : "true");
      // aria-disabled alone is the state signal; the machine also locks clicks
      // so a fast double tap can never advance two steps.
      btn.disabled = false;
    });
    var group = el.yes && el.yes.closest(".choices");
    if (group) group.classList.toggle("is-busy", !enabled);
  }

  function hint(text) {
    if (el.hint) el.hint.textContent = text || "";
  }

  function showEscape(show) {
    if (!el.escape) return;
    if (show) {
      el.escape.hidden = false;
      window.UghAnimations && window.UghAnimations.reveal(el.escape);
      window.setTimeout(function () {
        var first = el.escape.querySelector(".btn");
        if (first && !reduced) first.focus({ preventScroll: true });
      }, reduced ? 0 : 420);
    } else {
      el.escape.hidden = true;
    }
  }

  /* ------------------------------------------------------------------
     Rendering per state
     ------------------------------------------------------------------ */

  function renderState(event, payload, snap) {
    if (event === "busy") {
      setInteractive(!payload.busy);
      return;
    }

    if (event === "reset") {
      renderReset();
      return;
    }

    if (event === "rejection") {
      updateMeters(payload.step);
      setMood(payload.mood);
      applyScales(payload.yesScale, payload.noScale);
      hint(payload.last ? "خب... بازم می‌تونی جواب بدی." : "");
      return;
    }

    if (event === "freeChoice") {
      showEscape(true);
      hint("انتخاب با خودته.");
      return;
    }

    if (event === "forgiven") {
      runSuccess();
      return;
    }
  }

  function renderReset() {
    typer.cancel();
    typer.setText("");
    updateMeters(0);
    setMood("neutral");
    applyScales(1, 1);
    el.yes && el.yes.classList.remove("is-gone");
    el.no && el.no.classList.remove("is-gone");
    [el.yes, el.no].forEach(function (btn) {
      if (!btn) return;
      btn.removeAttribute("hidden");
      btn.removeAttribute("aria-disabled");
      btn.style.visibility = "";
    });
    showEscape(false);
    hint("");
    root.setAttribute("data-act", "intro");
    setVar("--mood-warmth", "0");
    document.title = "Operation: Un-Ghahr — مأموریت خروج از منطقه قهر";
    window.UghAnimations && window.UghAnimations.reveal(el.protocol);
  }

  /* ------------------------------------------------------------------
     Typewriter choreography
     ------------------------------------------------------------------ */

  var introToken = 0;
  var forgivenessIntroStarted = false;

  /**
   * Reveal the two choices and make them operable. Hidden via `hidden` (not
   * inline styles) so focus, clicks and visibility all agree.
   */
  function showChoices(show) {
    [el.yes, el.no].forEach(function (btn) {
      if (!btn) return;
      if (show) {
        btn.removeAttribute("hidden");
        btn.style.visibility = "";
      } else {
        btn.setAttribute("hidden", "");
      }
    });
  }

  function runForgivenessIntro() {
    // Click navigation and IntersectionObserver can report the same scene.
    if (forgivenessIntroStarted) return;
    if (state.getState().current !== "forgiveness_intro") return;
    forgivenessIntroStarted = true;
    var myToken = ++introToken;
    showChoices(false);
    setInteractive(false);
    hint("");

    typer
      .type(Messages.opener)
      .then(function (ok) {
        if (!ok || myToken !== introToken) return;
        return new Promise(function (r) { window.setTimeout(r, reduced ? 200 : 1500); });
      })
      .then(function () {
        if (myToken !== introToken) return;
        if (!state.askQuestion()) return false;
        return typer.replace(Messages.question, { speed: reduced ? 0 : 46, startDelay: reduced ? 0 : 140 });
      })
      .then(function (ok) {
        if (!ok || myToken !== introToken) return;
        showChoices(true);
        setInteractive(true);
        if (!reduced) el.yes && el.yes.focus({ preventScroll: true });
      });
  }

  var rejectionToken = 0;

  function runRejection(payload) {
    var myToken = ++rejectionToken;
    state.lock();
    setInteractive(false);
    hint("");

    typer
      .replace(payload.message, { speed: reduced ? 0 : 38, startDelay: reduced ? 0 : 140 })
      .then(function (ok) {
        if (!ok || myToken !== rejectionToken) return;
        state.unlock();
        setInteractive(true);
        if (payload.last) {
          // Retire the "No" button as the scripted joke ending...
          el.no && el.no.classList.add("is-gone");
          window.setTimeout(function () {
            if (myToken !== rejectionToken) return;
            el.no && el.no.setAttribute("hidden", "");
            state.openFreeChoice();
          }, reduced ? 60 : 520);
        }
      });
  }

  /* ------------------------------------------------------------------
     Success transition
     ------------------------------------------------------------------ */

  var successToken = 0;

  function runSuccess() {
    var myToken = ++successToken;
    state.lock();
    setInteractive(false);
    hint("");

    root.setAttribute("data-act", "success");
    setVar("--mood-warmth", "1");
    setVar("--mood-alert", "0");
    setMood("neutral");

    // Gold burst from the panel's centre.
    var rect = el.protocol ? el.protocol.getBoundingClientRect() : null;
    var burstX = rect ? ((rect.left + rect.width / 2) / window.innerWidth) * 100 : 50;
    var burstY = rect ? ((rect.top + rect.height / 2) / window.innerHeight) * 100 : 45;
    window.UghBurst && window.UghBurst.play({ x: burstX, y: burstY });

    document.title = "MISSION ACCOMPLISHED — Operation: Un-Ghahr";

    typer
      .replace("آشتی شد! دلم ریخت، این بار از خوشحالی 😭💛", { speed: reduced ? 0 : 34, startDelay: reduced ? 0 : 140 })
      .then(function () {
        return new Promise(function (r) {
          window.setTimeout(r, reduced ? 60 : 700);
        });
      })
      .then(function () {
        if (myToken !== successToken) return;
        state.revealInstagram();
        scrollToScene("instagram");
        window.UghAnimations &&
          window.UghAnimations.playPhoneEntrance(window.UghAnimations.getGsap());
        state.unlock();
        window.setTimeout(function () {
          if (myToken !== successToken) return;
          el.phone && window.UghAnimations && window.UghAnimations.reveal(el.phone);
        }, reduced ? 0 : 400);
      });
  }

  /* ------------------------------------------------------------------
     Events
     ------------------------------------------------------------------ */

  el.yes &&
    el.yes.addEventListener("click", function () {
      if (state.isLocked()) return;
      var snap = state.getState();
      if (snap.forgiven) return;
      if (snap.current === "forgiveness_intro") {
        // Answer early: still counts as forgiveness.
        typer.cancel();
      }
      state.forgive();
    });

  el.no &&
    el.no.addEventListener("click", function () {
      if (state.isLocked()) return;
      var snap = state.getState();
      if (snap.forgiven) return;
      if (snap.current === "forgiveness_intro") {
        // Visitor rushed ahead of the typing — jump to the question first.
        typer.cancel();
        state.askQuestion();
        showChoices(true);
        setInteractive(true);
        typer.setText(Messages.question);
      }
      var step = state.reject();
      if (step) {
        var payload = {
          step: step,
          total: Messages.rejections.length,
          message: Messages.rejections[step - 1],
          mood: Messages.rejectionMoods[step - 1],
          last: step >= Messages.rejections.length,
          yesScale: state.getState().yesScale,
          noScale: state.getState().noScale
        };
        runRejection(payload);
      }
    });

  el.restart &&
    el.restart.addEventListener("click", function () {
      resetAll();
    });

  el.replay &&
    el.replay.addEventListener("click", function (e) {
      e.preventDefault();
      resetAll();
    });

  if (el.skipLink) {
    el.skipLink.addEventListener("click", function () {
      root.setAttribute("data-act", "success");
      setVar("--mood-warmth", "0.8");
    });
  }

  function resetAll() {
    successToken += 1;
    rejectionToken += 1;
    introToken += 1;
    forgivenessIntroStarted = false;
    state.reset();
    renderReset();
    scrollToScene("intro");
    window.setTimeout(function () {
      window.UghAnimations && window.UghAnimations.refreshReduced && window.UghAnimations.refreshReduced();
    }, 0);
  }

  // Scroll cues in the first two scenes move the state forward.
  var scrollCues = document.querySelectorAll("[data-scroll-to]");
  Array.prototype.forEach.call(scrollCues, function (link) {
    link.addEventListener("click", function (e) {
      e.preventDefault();
      var target = link.getAttribute("data-scroll-to");
      if (target === "evidence") {
        state.goToEvidence();
        scrollToScene("evidence");
      } else if (target === "forgiveness") {
        state.goToForgiveness();
        scrollToScene("forgiveness");
        if (!state.getState().forgiven) runForgivenessIntro();
      } else if (target === "instagram") {
        scrollToScene("instagram");
      }
    });
  });

  // A scene becomes active when it is the one filling the viewport.
  if ("IntersectionObserver" in window) {
    var observeScenes = function () {
      Object.keys(el.scenes).forEach(function (key) {
        if (el.scenes[key]) sceneObserver.observe(el.scenes[key]);
      });
    };
    var sceneObserver = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.intersectionRatio < 0.55) return;
          var name = entry.target.getAttribute("data-scene");
          if (name === "evidence") state.goToEvidence();
          if (name === "forgiveness") {
            state.goToForgiveness();
            var snap = state.getState();
            if (!snap.forgiven && snap.rejectionStep === 0) runForgivenessIntro();
          }
        });
      },
      { threshold: [0.55] }
    );
    observeScenes();
  }

  state.subscribe(renderState);

  /* ------------------------------------------------------------------
     Phone fallback for reduced motion / very small screens
     ------------------------------------------------------------------ */

  function syncPhoneFallback() {
    if (!el.phone || !el.phoneFallback) return;
    var reduce = window.UghAnimations ? window.UghAnimations.isReduced() : reduced;
    el.phoneFallback.hidden = true;
    el.phone.hidden = false;
    if (reduce && window.innerWidth < 380) {
      el.phoneFallback.hidden = false;
      el.phone.hidden = true;
    }
  }
  syncPhoneFallback();
  window.addEventListener("resize", syncPhoneFallback, { passive: true });

  /* ------------------------------------------------------------------
     Boot animation layer (GSAP optional) and start the intro
     ------------------------------------------------------------------ */

  applyScales(1, 1);
  updateMeters(0);

  if (window.UghAnimations) {
    window.UghAnimations.boot();
  }

  // Expose a tiny read-only API for QA / future phases.
  window.UghApp = {
    state: state,
    scrollToScene: scrollToScene,
    reset: resetAll,
    version: "1.1.0"
  };
})();
