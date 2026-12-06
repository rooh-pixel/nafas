/**
 * grade.js — Per-scene colour grading (Phase M2).
 *
 * Read-only toward the experience: it observes scroll position and the
 * existing `data-act` attribute, and writes only `html[data-grade]`, the
 * `theme-color` meta and a short-lived `grade-leak` class. It never calls the
 * state machine and never changes DOM structure.
 *
 * grade = "finale" once the apology succeeded (data-act="success") or while the
 *         Instagram scene is in view; otherwise the scene under the viewport
 *         centre: intro | evidence | forgiveness.
 *
 * Safe to remove: delete this file, css/grade.css, the `.ambient__grade` div and
 * the two tags in index.html.
 */
(function () {
  "use strict";

  var html = document.documentElement;
  var root = document.getElementById("experience-root");
  var scenes = Array.prototype.slice.call(document.querySelectorAll(".scene[data-scene]"));
  if (!scenes.length) return;

  var meta = document.querySelector('meta[name="theme-color"]');
  var THEME = {
    intro: "#0d0809",
    evidence: "#080b10",
    forgiveness: "#0e0b18",
    finale: "#160f0d"
  };

  var reduceMq = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  var current = "";
  var leakTimer = 0;
  var ticking = false;

  function pick() {
    if (root && root.getAttribute("data-act") === "success") return "finale";
    var mid = window.innerHeight * 0.5;
    var found = "intro";
    for (var i = 0; i < scenes.length; i++) {
      var r = scenes[i].getBoundingClientRect();
      if (r.top <= mid && r.bottom > mid) {
        found = scenes[i].getAttribute("data-scene");
        break;
      }
      if (r.top <= mid) found = scenes[i].getAttribute("data-scene");
    }
    return found === "instagram" || found === "success" ? "finale" : found;
  }

  function leak() {
    if (reduceMq && reduceMq.matches) return;
    html.classList.remove("grade-leak");
    void html.offsetWidth; // restart the animation
    html.classList.add("grade-leak");
    clearTimeout(leakTimer);
    leakTimer = window.setTimeout(function () {
      html.classList.remove("grade-leak");
    }, 1200);
  }

  function apply() {
    ticking = false;
    var next = pick();
    if (next === current) return;
    var first = current === "";
    current = next;
    html.setAttribute("data-grade", next);
    if (meta && THEME[next]) meta.setAttribute("content", THEME[next]);
    if (!first) leak();
  }

  function schedule() {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(apply);
  }

  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule, { passive: true });
  window.addEventListener("ugh:scene-change", schedule);
  window.addEventListener("ugh:forgiven", schedule);
  window.addEventListener("ugh:reset", schedule);

  if (root && "MutationObserver" in window) {
    new MutationObserver(schedule).observe(root, { attributes: true, attributeFilter: ["data-act"] });
  }

  apply();
})();
