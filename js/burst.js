/**
 * burst.js — Lightweight gold particle burst for the success moment.
 *
 * Pure DOM + CSS keyframes; no library, no canvas. Particles are removed
 * as soon as their animation ends so nothing keeps running in the tab.
 * Disabled under prefers-reduced-motion.
 */
(function () {
  "use strict";

  if (window.UghBurst) return;

  var layer = null;

  function getLayer() {
    if (!layer) layer = document.getElementById("burst-layer");
    return layer;
  }

  function reducedMotion() {
    return (
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  }

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  /**
   * @param {{x?: number, y?: number, count?: number}} options
   *        x/y are viewport percentages (default: center).
   */
  function play(options) {
    var host = getLayer();
    if (!host || reducedMotion()) return 0;

    var o = options || {};
    var count = o.count || (window.innerWidth < 600 ? 28 : 46);
    var originX = typeof o.x === "number" ? o.x : 50;
    var originY = typeof o.y === "number" ? o.y : 42;
    var frag = document.createDocumentFragment();

    for (var i = 0; i < count; i += 1) {
      var spark = document.createElement("span");
      spark.className = "burst__spark";
      var angle = rand(-Math.PI, Math.PI);
      var distance = rand(70, 260);
      var size = rand(3, 8);

      spark.style.setProperty("--x", originX + rand(-6, 6) + "%");
      spark.style.setProperty("--y", originY + rand(-6, 6) + "%");
      spark.style.setProperty("--size", size.toFixed(1) + "px");
      spark.style.setProperty("--dx", (Math.cos(angle) * distance).toFixed(1) + "px");
      spark.style.setProperty("--dy", (Math.sin(angle) * distance - rand(40, 140)).toFixed(1) + "px");
      spark.style.setProperty("--dur", Math.round(rand(900, 1700)) + "ms");
      spark.style.setProperty("--delay", Math.round(rand(0, 260)) + "ms");
      spark.style.setProperty("--grow", rand(0.6, 1.4).toFixed(2));

      spark.addEventListener("animationend", function () {
        this.remove();
      });

      frag.appendChild(spark);
    }

    host.appendChild(frag);
    return count;
  }

  window.UghBurst = { play: play };
})();
