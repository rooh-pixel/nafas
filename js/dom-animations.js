/**
 * dom-animations.js — Optional cinematic layer for the DOM.
 *
 * GSAP is loaded lazily and pinned. If it fails to load (offline, blocked
 * CDN, GitHub Pages hiccup), every helper here degrades to IntersectionObserver
 * reveals and CSS transitions — the site keeps working with no animation lib.
 *
 * Owned properties: opacity / transform on [data-reveal], .evidence-card tilt,
 * scene focus. The Three.js layer must not write to these (see contract).
 */
(function () {
  "use strict";

  if (window.UghAnimations) return;

  var GSAP_SRC = "https://cdn.jsdelivr.net/npm/gsap@3.12.5/dist/gsap.min.js";
  var SCROLLTRIGGER_SRC =
    "https://cdn.jsdelivr.net/npm/gsap@3.12.5/dist/ScrollTrigger.min.js";

  var state = {
    gsap: null,
    scrollTrigger: null,
    loading: null,
    reduced: false
  };

  function mediaQuery() {
    return window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  }

  function refreshReduced() {
    var mq = mediaQuery();
    state.reduced = !!(mq && mq.matches);
    return state.reduced;
  }

  refreshReduced();

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var el = document.createElement("script");
      el.src = src;
      el.async = true;
      el.onload = function () { resolve(true); };
      el.onerror = function () { reject(new Error("failed: " + src)); };
      document.head.appendChild(el);
    });
  }

  /**
   * Load GSAP + ScrollTrigger asynchronously. Never rejects: resolves null
   * when unavailable so callers can fall back silently.
   */
  function ensureGsap() {
    if (state.loading) return state.loading;
    if (state.reduced) return Promise.resolve(null);

    state.loading = loadScript(GSAP_SRC)
      .then(function () {
        if (!window.gsap) throw new Error("gsap missing");
        return loadScript(SCROLLTRIGGER_SRC).catch(function () { return null; });
      })
      .then(function () {
        if (!window.gsap) return null;
        state.gsap = window.gsap;
        state.scrollTrigger = window.ScrollTrigger || null;
        if (state.scrollTrigger && state.gsap.registerPlugin) {
          state.gsap.registerPlugin(state.scrollTrigger);
        }
        return state.gsap;
      })
      .catch(function () {
        return null;
      });

    return state.loading;
  }

  /* ---------------------------------------------------------------
     Reveal system
     --------------------------------------------------------------- */

  var revealObserver = null;

  function revealImmediately(el) {
    el.classList.add("is-revealed");
  }

  function initRevealFallback(root) {
    var nodes = (root || document).querySelectorAll("[data-reveal]");
    if (!("IntersectionObserver" in window)) {
      Array.prototype.forEach.call(nodes, revealImmediately);
      return;
    }

    revealObserver = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          var el = entry.target;
          var delay = parseFloat(getComputedStyle(el).getPropertyValue("--reveal-delay")) || 0;
          window.setTimeout(function () { revealImmediately(el); }, delay);
          revealObserver.unobserve(el);
        });
      },
      { rootMargin: "0px 0px -12% 0px", threshold: 0.12 }
    );

    Array.prototype.forEach.call(nodes, function (el) {
      // Elements already in view on load reveal straight away (intro).
      revealObserver.observe(el);
    });
  }

  function initRevealGsap(gsap) {
    var nodes = Array.prototype.slice.call(document.querySelectorAll("[data-reveal]"));
    if (!nodes.length) return;

    var byScene = new Map();
    nodes.forEach(function (el) {
      var scene = el.closest("[data-scene]");
      var key = scene ? scene : document.body;
      if (!byScene.has(key)) byScene.set(key, []);
      byScene.get(key).push(el);
    });

    byScene.forEach(function (group, sceneEl) {
      var batch = [];
      group.forEach(function (el) {
        batch.push({
          el: el,
          delay: (parseFloat(getComputedStyle(el).getPropertyValue("--reveal-delay")) || 0) / 1000
        });
      });

      var tl = gsap.timeline({
        paused: true,
        defaults: { ease: "power3.out", duration: 0.85 }
      });

      batch.forEach(function (item) {
        tl.fromTo(
          item.el,
          { opacity: 0, y: 26, scale: 0.985 },
          { opacity: 1, y: 0, scale: 1, clearProps: "transform" },
          item.delay
        );
        tl.call(
          function () { item.el.classList.add("is-revealed"); },
          null,
          0
        );
      });

      var play = function () {
        if (tl.progress() === 0 && !tl._startedOnce) {
          tl._startedOnce = true;
          tl.play();
        }
      };

      if (!("IntersectionObserver" in window)) {
        play();
        return;
      }

      var io = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              play();
              io.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.1, rootMargin: "0px 0px -10% 0px" }
      );
      io.observe(sceneEl);
    });
  }

  /* ---------------------------------------------------------------
     Scene 01 — intro sequence (system indicator -> panel)
     --------------------------------------------------------------- */

  function playIntro(gsap) {
    var indicator = document.querySelector(".sys-indicator");
    var panel = document.querySelector(".alert-panel");
    if (!panel) return;

    if (!gsap) {
      [indicator, panel].forEach(function (el) {
        if (el) revealImmediately(el);
      });
      return;
    }

    var tl = gsap.timeline({ defaults: { ease: "power3.out" } });
    if (indicator) {
      tl.fromTo(
        indicator,
        { opacity: 0, y: -10 },
        { opacity: 1, y: 0, duration: 0.7, onComplete: function () { indicator.classList.add("is-revealed"); } },
        0
      );
    }
    tl.fromTo(
      panel,
      { opacity: 0, y: 40, scale: 0.965, filter: "blur(6px)" },
      {
        opacity: 1,
        y: 0,
        scale: 1,
        filter: "blur(0px)",
        duration: 1.15,
        onComplete: function () { panel.classList.add("is-revealed"); }
      },
      0.25
    );
    var kids = panel.querySelectorAll(
      ".alert-panel__kicker, .alert-panel__title, .alert-panel__mission, .alert-panel__scroll"
    );
    tl.fromTo(
      kids,
      { opacity: 0, y: 18 },
      { opacity: 1, y: 0, duration: 0.7, stagger: 0.12 },
      0.55
    );
  }

  /* ---------------------------------------------------------------
     Card tilt (pointer only, tiny range, disabled on touch)
     --------------------------------------------------------------- */

  function initTilt(root) {
    if (state.reduced) return;
    if (!window.matchMedia || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;

    var cards = (root || document).querySelectorAll(".evidence-card");
    Array.prototype.forEach.call(cards, function (card) {
      var frame = 0;

      function onMove(e) {
        if (frame) return;
        frame = requestAnimationFrame(function () {
          frame = 0;
          var rect = card.getBoundingClientRect();
          var px = (e.clientX - rect.left) / rect.width - 0.5;
          var py = (e.clientY - rect.top) / rect.height - 0.5;
          card.style.transform =
            "perspective(900px) rotateX(" + (-py * 5).toFixed(2) + "deg) rotateY(" +
            (px * 6).toFixed(2) + "deg) translateY(-3px)";
        });
      }

      function onLeave() {
        card.style.transform = "";
      }

      card.addEventListener("pointermove", onMove);
      card.addEventListener("pointerleave", onLeave);
    });
  }

  /* ---------------------------------------------------------------
     Scene focus: dim whichever act is not current
     --------------------------------------------------------------- */

  var focusObserver = null;

  function initSceneFocus() {
    if (state.reduced) return;
    var scenes = document.querySelectorAll(".scene");
    if (!scenes.length) return;

    if (focusObserver) focusObserver.disconnect();
    focusObserver = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          entry.target.classList.toggle("is-dimmed", entry.intersectionRatio < 0.4);
        });
      },
      { threshold: [0, 0.4, 0.75] }
    );
    Array.prototype.forEach.call(scenes, function (s) { focusObserver.observe(s); });
  }

  /* ---------------------------------------------------------------
     Light parallax for the ambient layer
     --------------------------------------------------------------- */

  function initParallax() {
    if (state.reduced) return;
    var dust = document.querySelector(".ambient__dust");
    if (!dust) return;
    var raf = 0;
    var lastScroll = 0;

    function onScroll() {
      lastScroll = window.scrollY || window.pageYOffset;
      if (raf) return;
      raf = requestAnimationFrame(function () {
        raf = 0;
        var shift = Math.min(60, lastScroll * 0.06);
        dust.style.setProperty("--parallax", shift.toFixed(1) + "px");
        dust.style.translate = "0 " + shift.toFixed(1) + "px";
      });
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  /* ---------------------------------------------------------------
     Phone entrance (success scene)
     --------------------------------------------------------------- */

  function playPhoneEntrance(gsap) {
    var stage = document.querySelector(".phone-stage");
    var phone = document.querySelector(".phone");
    if (!stage) return;

    if (!gsap || state.reduced) {
      if (phone) phone.style.transform = "";
      revealImmediately(stage);
      return;
    }

    gsap.fromTo(
      phone,
      { rotateY: 34, rotateX: 10, y: 40, opacity: 0, scale: 0.9 },
      {
        rotateY: 0,
        rotateX: 0,
        y: 0,
        opacity: 1,
        scale: 1,
        duration: 1.4,
        ease: "power3.out",
        onComplete: function () {
          gsap.set(phone, { clearProps: "transform,opacity" });
        }
      }
    );
    revealImmediately(stage);
  }

  /* ---------------------------------------------------------------
     Boot
     --------------------------------------------------------------- */

  function boot() {
    var gsap = state.gsap;
    if (gsap) {
      document.documentElement.classList.add("js-anim");
      initRevealGsap(gsap);
      playIntro(gsap);
    } else {
      initRevealFallback(document);
      revealImmediately(document.querySelector(".alert-panel") || document.body);
    }
    initTilt(document);
    initSceneFocus();
    initParallax();

    var mq = mediaQuery();
    if (mq && mq.addEventListener) {
      mq.addEventListener("change", refreshReduced);
    }
  }

  window.UghAnimations = {
    boot: boot,
    ensureGsap: ensureGsap,
    playPhoneEntrance: playPhoneEntrance,
    reveal: revealImmediately,
    refreshReduced: refreshReduced,
    isReduced: function () { return state.reduced; },
    getGsap: function () { return state.gsap; }
  };
})();
