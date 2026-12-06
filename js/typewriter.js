/**
 * typewriter.js — One-at-a-time typewriter with whole-line dissolve.
 *
 * Replacing a line (replace()) no longer erases it letter by letter: the whole
 * sentence leaves at once (dissolve(): words blur/lift away in a quick wave),
 * then the next sentence is typed gradually. erase() stays for API compat.
 *
 * Rules enforced here:
 *  - a new run always cancels the previous one (never two writers at once)
 *  - writes are batched per animation frame (no layout thrash)
 *  - respects prefers-reduced-motion (instant text)
 *  - emoji/surrogate pairs are never split in half
 *
 * API: UghTypewriter.create({ element, caret, ... })
 */
(function () {
  "use strict";

  if (window.UghTypewriter) return;

  var graphemeSplit = (function () {
    if (typeof Intl !== "undefined" && typeof Intl.Segmenter === "function") {
      var seg = new Intl.Segmenter("fa", { granularity: "grapheme" });
      return function (text) {
        return Array.from(seg.segment(text), function (s) { return s.segment; });
      };
    }
    return function (text) { return Array.from(text); };
  })();

  function prefersReducedMotion() {
    return (
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  }

  var HARD_RE = /^[.!؟?…]$/;
  var SOFT_RE = /^[،,؛;:]$/;
  var hardPause = 260;
  var softPause = 150;

  function now() {
    return typeof performance !== "undefined" && performance.now
      ? performance.now()
      : Date.now();
  }

  function create(options) {
    var opts = options || {};
    var element = opts.element;
    var caret = opts.caret || null;
    var speed = typeof opts.speed === "number" ? opts.speed : 42;
    var eraseSpeed = typeof opts.eraseSpeed === "number" ? opts.eraseSpeed : 22;
    var startDelay = typeof opts.startDelay === "number" ? opts.startDelay : 320;
    var eraseDelay = typeof opts.eraseDelay === "number" ? opts.eraseDelay : 0;
    var settleDelay = typeof opts.settleDelay === "number" ? opts.settleDelay : 220;
    var dissolveMs = typeof opts.dissolveMs === "number" ? opts.dissolveMs : 340;

    if (!element) throw new Error("UghTypewriter: element is required");

    var rafId = 0;
    var token = 0;
    var busy = false;
    // The timer currently scheduled by the active run. A new run clears it,
    // otherwise a cancelled run's pending timer could start a second writer.
    var pendingTimer = 0;
    var dissolving = false;
    var textNode = document.createTextNode("");
    var textEl = document.createElement("span");
    textEl.className = "typewriter__inner";
    textEl.appendChild(textNode);
    element.textContent = "";
    element.appendChild(textEl);
    // Shrink-to-fit so the caret always sits right after the last glyph.
    element.style.display = "inline-block";
    element.style.maxWidth = "100%";

    var textWrap = element.closest(".typewriter") || element.parentNode;

    function setIdle(isIdle) {
      if (textWrap && textWrap.classList) {
        textWrap.classList.toggle("is-idle", !!isIdle);
        // "hot ink": the line glows while it is being written and cools after.
        textWrap.classList.toggle("is-typing", !isIdle);
      }
    }

    /** Put the real text node back if a dissolve was interrupted. */
    function restoreDissolve() {
      if (!dissolving) return;
      dissolving = false;
      textEl.textContent = "";
      textEl.appendChild(textNode);
      element.classList.remove("is-out");
    }

    function cancel() {
      token += 1;
      busy = false;
      restoreDissolve();
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (pendingTimer) {
        clearTimeout(pendingTimer);
        pendingTimer = 0;
      }
      return token;
    }

    function schedule(fn, ms) {
      pendingTimer = setTimeout(function () {
        pendingTimer = 0;
        fn();
      }, ms);
    }

    function setText(text) {
      textNode.nodeValue = text;
    }

    /** Delay that a later cancel() can abort. */
    function wait(ms) {
      return new Promise(function (resolve) {
        schedule(function () { resolve(true); }, ms);
      });
    }

    /**
     * Type `text`. Resolves true when finished, false when cancelled.
     */
    function type(text, overrides) {
      var myToken = cancel();
      var o = overrides || {};
      var chars = graphemeSplit(String(text));
      var perChar = typeof o.speed === "number" ? o.speed : speed;
      var delay = typeof o.startDelay === "number" ? o.startDelay : startDelay;
      var instant = prefersReducedMotion() || perChar <= 0;

      busy = true;
      setIdle(false);
      setText("");

      return new Promise(function (resolve) {
        if (instant) {
          schedule(function () {
            if (myToken !== token) return resolve(false);
            setText(String(text));
            busy = false;
            setIdle(true);
            resolve(true);
          }, Math.min(delay, 120));
          return;
        }

        var index = 0;
        var last = 0;
        var pauseUntil = 0;

        function frame(t) {
          if (myToken !== token) return resolve(false);
          if (!last) last = t;
          // Speech-like rhythm: a short beat after punctuation.
          if (t < pauseUntil) {
            last = t;
            rafId = requestAnimationFrame(frame);
            return;
          }
          if (t - last >= perChar) {
            var advance = Math.max(1, Math.floor((t - last) / perChar));
            var next = index;
            while (advance > 0 && next < chars.length) {
              next += 1;
              advance -= 1;
              var ch = chars[next - 1];
              var following = chars[next] || "";
              if (next < chars.length && !HARD_RE.test(following) && !SOFT_RE.test(following)) {
                if (HARD_RE.test(ch)) { pauseUntil = t + hardPause; break; }
                if (SOFT_RE.test(ch)) { pauseUntil = t + softPause; break; }
              }
            }
            index = next;
            setText(chars.slice(0, index).join(""));
            last = t;
          }
          if (index >= chars.length) {
            busy = false;
            setIdle(true);
            return resolve(true);
          }
          rafId = requestAnimationFrame(frame);
        }

        schedule(function () {
          if (myToken !== token) return resolve(false);
          rafId = requestAnimationFrame(frame);
        }, delay);
      });
    }

    /**
     * Erase the current text. Resolves true when empty.
     */
    function erase(overrides) {
      var myToken = cancel();
      var o = overrides || {};
      var perChar = typeof o.speed === "number" ? o.speed : eraseSpeed;
      var delay = typeof o.delay === "number" ? o.delay : eraseDelay;
      var instant = prefersReducedMotion() || perChar <= 0;

      busy = true;
      setIdle(false);

      return new Promise(function (resolve) {
        var current = graphemeSplit(textNode.nodeValue || "");

        if (instant) {
          schedule(function () {
            if (myToken !== token) return resolve(false);
            setText("");
            busy = false;
            setIdle(true);
            resolve(true);
          }, Math.min(delay, 120));
          return;
        }

        var last = 0;

        function frame(t) {
          if (myToken !== token) return resolve(false);
          if (!last) last = t;
          if (t - last >= perChar) {
            var drop = Math.max(1, Math.floor((t - last) / perChar));
            current = current.slice(0, Math.max(0, current.length - drop));
            setText(current.join(""));
            last = t;
          }
          if (current.length === 0) {
            busy = false;
            setIdle(true);
            return resolve(true);
          }
          rafId = requestAnimationFrame(frame);
        }

        schedule(function () {
          if (myToken !== token) return resolve(false);
          rafId = requestAnimationFrame(frame);
        }, delay);
      });
    }

    /**
     * Remove the whole current line at once. Words blur and lift away in a
     * quick wave (about a third of a second in total), never letter by letter.
     * Resolves true when the line is empty, false when cancelled.
     */
    function dissolve(overrides) {
      var myToken = cancel();
      var o = overrides || {};
      var hold = typeof o.delay === "number" ? o.delay : eraseDelay;
      var current = textNode.nodeValue || "";
      var instant = prefersReducedMotion() || !current;

      busy = true;
      setIdle(false);
      if (textWrap && textWrap.classList) textWrap.classList.remove("is-typing");

      return new Promise(function (resolve) {
        function finish() {
          dissolving = false;
          textEl.textContent = "";
          textNode.nodeValue = "";
          textEl.appendChild(textNode);
          // Drop the out-state without playing the transition backwards.
          element.classList.add("is-reset");
          element.classList.remove("is-out");
          void element.offsetWidth;
          element.classList.remove("is-reset");
          busy = false;
          setIdle(true);
          resolve(true);
        }

        schedule(function () {
          if (myToken !== token) return resolve(false);
          if (instant) {
            setText("");
            busy = false;
            setIdle(true);
            return resolve(true);
          }

          var words = [];
          var frag = document.createDocumentFragment();
          current.split(/(\s+)/).forEach(function (part) {
            if (!part) return;
            if (/^\s+$/.test(part)) {
              frag.appendChild(document.createTextNode(part));
            } else {
              var w = document.createElement("span");
              w.className = "typewriter__word";
              w.textContent = part;
              frag.appendChild(w);
              words.push(w);
            }
          });

          textEl.textContent = "";
          textEl.appendChild(frag);
          dissolving = true;

          var step = Math.min(36, 220 / Math.max(1, words.length));
          words.forEach(function (w, i) {
            w.style.transitionDelay = Math.round(i * step) + "ms";
          });
          void textEl.offsetWidth;
          element.classList.add("is-out");

          var total = Math.round((words.length - 1) * step + dissolveMs);
          schedule(function () {
            if (myToken !== token) return resolve(false);
            finish();
          }, total + 30);
        }, Math.max(0, hold));
      });
    }

    /** Dissolve whatever is showing, then type the next line. */
    function replace(text, overrides) {
      var o = overrides || {};
      cancel();
      return dissolve({ delay: typeof o.eraseDelay === "number" ? o.eraseDelay : eraseDelay })
        .then(function (ok) {
          if (!ok) return false;
          return wait(settleDelay);
        })
        .then(function (ok) {
          if (!ok) return false;
          return type(text, o);
        });
    }

    return {
      type: type,
      erase: erase,
      dissolve: dissolve,
      replace: replace,
      cancel: cancel,
      isBusy: function () { return busy; },
      getText: function () { return textNode.nodeValue || ""; },
      setText: function (text) { cancel(); setText(text); setIdle(true); }
    };
  }

  window.UghTypewriter = {
    create: create,
    prefersReducedMotion: prefersReducedMotion
  };
})();
