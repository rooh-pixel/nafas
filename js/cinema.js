/**
 * cinema.js — Cinematic DOM effects (no 3D, no GSAP required).
 *
 * Owns only presentation. It never touches the state machine: it observes
 * attributes the view layer already writes (data-act on #experience-root,
 * the "01 / 05" step counter, --mood-tension) and reacts to them.
 *
 *  - letterbox "curtain" that opens on load, tightens with tension, flashes
 *    open on success (CSS: .cine__bar, html.cine-*)
 *  - decode effect for LTR system text ([data-decode])
 *  - cursor light (ambient + panels), magnetic buttons, press ripple
 *  - panel "hit" on every refusal, anamorphic flare on forgiveness
 *
 * Everything is cosmetic: if this file fails, the experience still works
 * (CSS has a fail-safe that opens the curtain on its own).
 */
(function () {
  "use strict";

  if (window.UghCinema) return;

  var html = document.documentElement;
  var root = document.getElementById("experience-root");

  function reduced() {
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  var fine = !!(window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches);

  /* ------------------------------------------------------------------
     Letterbox curtain
     ------------------------------------------------------------------ */

  var barTimers = [];

  function later(fn, ms) {
    var id = window.setTimeout(fn, ms);
    barTimers.push(id);
    return id;
  }

  function openCurtain(delay) {
    html.classList.add("cine-opening");
    later(function () {
      html.classList.add("cine-open");
      later(function () { html.classList.remove("cine-opening"); }, 1700);
    }, delay);
  }

  function replayCurtain() {
    // "Rewind": the curtain closes, then opens on the intro again.
    html.classList.remove("cine-tense");
    html.classList.add("cine-closing");
    html.classList.remove("cine-open");
    later(function () {
      html.classList.remove("cine-closing");
      openCurtain(120);
    }, 700);
  }

  /* ------------------------------------------------------------------
     Decode effect
     ------------------------------------------------------------------ */

  var POOL = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&<>/=+*";

  function rnd(i, f) {
    var s = Math.sin(i * 12.9898 + f * 78.233) * 43758.5453;
    return s - Math.floor(s);
  }

  function wrapChars(el) {
    var spans = [];
    (function walk(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (n) {
        if (n.nodeType === 3) {
          var frag = document.createDocumentFragment();
          Array.from(n.nodeValue).forEach(function (ch) {
            if (/\s/.test(ch)) {
              frag.appendChild(document.createTextNode(ch));
              return;
            }
            var s = document.createElement("span");
            s.className = "dc";
            s.textContent = ch;
            s.__final = ch;
            frag.appendChild(s);
            spans.push(s);
          });
          n.parentNode.replaceChild(frag, n);
        } else if (n.nodeType === 1) {
          walk(n);
        }
      });
    })(el);
    return spans;
  }

  /**
   * Scramble-then-resolve the (Latin, left-to-right) text of `el`.
   * Returns a promise; resolves when the original markup is back.
   */
  function decode(el, opts) {
    var o = opts || {};
    if (!el || el.__decoding) return Promise.resolve();
    if (reduced()) return Promise.resolve();

    var original = el.innerHTML;
    var wasHidden = el.getAttribute("aria-hidden");
    var sr = document.createElement("span");
    sr.className = "visually-hidden";
    sr.textContent = (el.textContent || "").replace(/\s+/g, " ").trim();

    var spans;
    try {
      spans = wrapChars(el);
    } catch (e) {
      el.innerHTML = original;
      return Promise.resolve();
    }
    if (!spans.length) return Promise.resolve();

    el.__decoding = true;
    el.parentNode.insertBefore(sr, el);
    el.setAttribute("aria-hidden", "true");

    // Lock every glyph box so scrambling never reflows the line.
    var widths = spans.map(function (s) { return s.getBoundingClientRect().width; });
    spans.forEach(function (s, i) { s.style.width = widths[i] + "px"; });

    var stagger = typeof o.stagger === "number" ? o.stagger : 38;
    var base = typeof o.base === "number" ? o.base : 380;
    var seed = typeof o.seed === "number" ? o.seed : 1;
    var plan = spans.map(function (s, i) {
      var inEm = !!(s.closest && s.closest("em"));
      var start = i * stagger;
      var resolveAt = start + base + rnd(i, seed) * 240 + (inEm ? 340 : 0);
      return { start: start, resolveAt: resolveAt, done: false, lastSwap: -999 };
    });
    var endAt = Math.max.apply(null, plan.map(function (p) { return p.resolveAt; })) + 720;

    return new Promise(function (resolve) {
      var t0 = 0;
      var delay = typeof o.delay === "number" ? o.delay : 0;
      var rafId = 0;
      var timer = 0;

      function restore() {
        if (rafId) cancelAnimationFrame(rafId);
        if (timer) clearTimeout(timer);
        el.innerHTML = original;
        if (wasHidden === null) el.removeAttribute("aria-hidden");
        else el.setAttribute("aria-hidden", wasHidden);
        if (sr.parentNode) sr.parentNode.removeChild(sr);
        el.__decoding = false;
        el.__cancelDecode = null;
        resolve();
      }

      el.__cancelDecode = restore;

      function frame(now) {
        if (!t0) t0 = now;
        var t = now - t0;
        spans.forEach(function (s, i) {
          var p = plan[i];
          if (p.done) return;
          if (t < p.start) return;
          if (t >= p.resolveAt) {
            p.done = true;
            s.textContent = s.__final;
            s.className = "dc is-set";
            return;
          }
          if (t - p.lastSwap > 55) {
            p.lastSwap = t;
            s.textContent = POOL.charAt(Math.floor(rnd(i, Math.floor(t / 55) + seed) * POOL.length));
            s.className = "dc is-scr";
          }
        });
        if (t >= endAt) return restore();
        rafId = requestAnimationFrame(frame);
      }

      timer = window.setTimeout(function () {
        timer = 0;
        rafId = requestAnimationFrame(frame);
      }, delay);
    });
  }

  var decodeItems = Array.prototype.slice.call(document.querySelectorAll("[data-decode]"));
  var decodeObserver = null;

  function runDecode(el) {
    if (el.__decoded) return;
    el.__decoded = true;
    var delay = parseInt(el.getAttribute("data-decode-delay") || "0", 10) || 0;
    decode(el, { delay: delay, seed: 1 + decodeItems.indexOf(el) });
  }

  function armDecode() {
    decodeItems.forEach(function (el) {
      if (el.__cancelDecode) el.__cancelDecode();
      el.__decoded = false;
    });
    if (!decodeObserver) {
      if (!("IntersectionObserver" in window)) {
        decodeItems.forEach(runDecode);
        return;
      }
      decodeObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.intersectionRatio >= 0.5) runDecode(entry.target);
        });
      }, { threshold: [0.5] });
    }
    decodeItems.forEach(function (el) {
      decodeObserver.unobserve(el);
      decodeObserver.observe(el);
    });
  }

  /* ------------------------------------------------------------------
     Cursor light, magnetic buttons, press ripple (fine pointers only)
     ------------------------------------------------------------------ */

  function initPointerFx() {
    var ambient = document.querySelector(".ambient");
    var raf = 0;
    var px = 0;
    var py = 0;
    var target = null;

    document.addEventListener(
      "pointermove",
      function (e) {
        if (e.pointerType === "touch") return;
        px = e.clientX;
        py = e.clientY;
        target = e.target && e.target.closest ? e.target.closest(".protocol, .evidence-card") : null;
        if (raf) return;
        raf = requestAnimationFrame(function () {
          raf = 0;
          if (ambient) {
            ambient.style.setProperty("--px", px + "px");
            ambient.style.setProperty("--py", py + "px");
            ambient.style.setProperty("--light-on", "1");
          }
          if (target) {
            var r = target.getBoundingClientRect();
            target.style.setProperty("--spot-x", px - r.left + "px");
            target.style.setProperty("--spot-y", py - r.top + "px");
          }
        });
      },
      { passive: true }
    );

    // Magnetic pull on the main buttons. Uses the independent `translate`
    // property, so it never fights the scale the view layer writes.
    var magnets = document.querySelectorAll(".choice, #profile-link");
    Array.prototype.forEach.call(magnets, function (btn) {
      btn.addEventListener("pointermove", function (e) {
        if (e.pointerType === "touch") return;
        var r = btn.getBoundingClientRect();
        var dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
        var dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
        btn.style.translate = (dx * 7).toFixed(1) + "px " + (dy * 5).toFixed(1) + "px";
      });
      btn.addEventListener("pointerleave", function () {
        btn.style.translate = "0 0";
      });
    });
  }

  function initRipples() {
    document.addEventListener(
      "pointerdown",
      function (e) {
        var btn = e.target && e.target.closest ? e.target.closest(".btn") : null;
        if (!btn || reduced()) return;
        var r = btn.getBoundingClientRect();
        var dot = document.createElement("span");
        dot.className = "btn__ripple";
        dot.setAttribute("aria-hidden", "true");
        dot.style.left = e.clientX - r.left + "px";
        dot.style.top = e.clientY - r.top + "px";
        dot.style.setProperty("--rs", String(Math.ceil(Math.max(r.width, r.height) / 5)));
        btn.appendChild(dot);
        dot.addEventListener("animationend", function () {
          if (dot.parentNode) dot.parentNode.removeChild(dot);
        });
        window.setTimeout(function () {
          if (dot.parentNode) dot.parentNode.removeChild(dot);
        }, 1200);
      },
      { passive: true }
    );
  }

  /* ------------------------------------------------------------------
     Panel hit on every refusal
     ------------------------------------------------------------------ */

  function initHit() {
    var protocol = document.getElementById("experience-ui");
    var step = document.getElementById("protocol-step");
    if (!protocol || !step || !("MutationObserver" in window)) return;
    var last = 0;
    var hitTimer = 0;

    new MutationObserver(function () {
      var n = parseInt(step.textContent, 10) || 0;
      if (n > 0 && n > last && !reduced()) {
        protocol.style.setProperty("--hit", (0.45 + n * 0.13).toFixed(2));
        protocol.classList.remove("is-hit");
        void protocol.offsetWidth;
        protocol.classList.add("is-hit");
        clearTimeout(hitTimer);
        hitTimer = window.setTimeout(function () { protocol.classList.remove("is-hit"); }, 760);
      }
      last = n;
    }).observe(step, { childList: true, characterData: true, subtree: true });
  }

  /* ------------------------------------------------------------------
     Evidence cards: staggered reveal (see css/cinema.css for why this is JS)
     ------------------------------------------------------------------ */

  function initEvidence() {
    var grid = document.querySelector(".evidence-grid");
    if (!grid) return;
    var cards = Array.prototype.slice.call(grid.querySelectorAll(".evidence-card"));

    function revealAll() {
      cards.forEach(function (card) {
        var delay = parseFloat(window.getComputedStyle(card).getPropertyValue("--reveal-delay")) || 0;
        window.setTimeout(function () { card.classList.add("is-revealed"); }, delay + 80);
      });
    }

    html.classList.add("cine-ready");
    if (!("IntersectionObserver" in window)) {
      revealAll();
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.intersectionRatio < 0.3) return;
        io.disconnect();
        revealAll();
      });
    }, { threshold: [0.3] });
    io.observe(grid);
  }

  /* ------------------------------------------------------------------
     Act changes: success flash + flare, replay rewind
     ------------------------------------------------------------------ */

  var flashTimer = 0;

  function playSuccess() {
    html.classList.remove("cine-tense");
    if (reduced()) return;
    var protocol = document.getElementById("experience-ui");
    var rect = protocol ? protocol.getBoundingClientRect() : null;
    var cx = rect ? ((rect.left + rect.width / 2) / window.innerWidth) * 100 : 50;
    var cy = rect ? rect.top + rect.height / 2 : window.innerHeight / 2;
    html.style.setProperty("--fx", cx.toFixed(1) + "%");
    html.style.setProperty("--fy", ((cy / window.innerHeight) * 100).toFixed(1) + "%");
    html.style.setProperty("--flare-y", cy.toFixed(0) + "px");
    html.classList.remove("cine-flash");
    void html.offsetWidth;
    html.classList.add("cine-flash");
    clearTimeout(flashTimer);
    flashTimer = window.setTimeout(function () { html.classList.remove("cine-flash"); }, 1900);
  }

  function initActObserver() {
    if (!root || !("MutationObserver" in window)) return;
    var current = root.getAttribute("data-act");
    new MutationObserver(function () {
      var next = root.getAttribute("data-act");
      if (next === current) return;
      var prev = current;
      current = next;
      if (next === "success" && prev !== "success") {
        playSuccess();
      } else if (next === "intro" && prev === "success") {
        // Replay: re-arm decoders and re-run the opening.
        var panel = document.querySelector(".alert-panel");
        if (panel) panel.classList.toggle("cine-alt");
        replayCurtain();
        armDecode();
      }
    }).observe(root, { attributes: true, attributeFilter: ["data-act"] });

    // Bars tighten only while the forgiveness scene is on screen.
    var scene = document.getElementById("scene-forgiveness");
    if (scene && "IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          var on = entry.intersectionRatio >= 0.5 && root.getAttribute("data-act") !== "success";
          html.classList.toggle("cine-tense", on);
        });
      }, { threshold: [0, 0.5] }).observe(scene);
    }
  }

  /* ------------------------------------------------------------------
     Boot
     ------------------------------------------------------------------ */

  function boot() {
    if (reduced()) {
      html.classList.remove("cine-on");
      return;
    }
    openCurtain(300);
    initEvidence();
    armDecode();
    initActObserver();
    initHit();
    initRipples();
    if (fine) initPointerFx();
  }

  window.UghCinema = {
    decode: decode,
    rearm: armDecode,
    version: "1.0.0"
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
