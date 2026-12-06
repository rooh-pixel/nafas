/**
 * scroll-story.js — Phase 02B: the scroll position as the director of the camera.
 *
 * No Three.js import. This module knows two things only:
 *   1. WHERE each story anchor ("stop") sits in scroll pixels, measured from the real DOM
 *      (sections, runways, phone stage), so it stays correct on any viewport, after a resize,
 *      a font load or when a section grows (e.g. the escape-hatch block appears);
 *   2. WHAT the camera/lights/environment look like at any scroll position: a monotone cubic
 *      (Fritsch–Carlson) spline through the pose of every stop. Monotone = no overshoot between
 *      two poses; C1 = no speed jump at a stop; two equal neighbouring poses = a calm dwell.
 *
 * Pose channels (see CH): camera az/r/y/tx/ty/tz/fov/roll and the mood channels
 * spread/glow/warm/key/fog/dust/ev/halo/dock consumed by the environment, lights and particles,
 * plus the Phase 03 object channels evStep (evidence card flights), holo (hologram convergence) and
 * phone (phone entrance). Object channels are NOT scaled by the mobile / reduced-motion factor:
 * they say WHERE an object is, and where it is must not depend on the viewport.
 *
 * The DOM is only READ here (getBoundingClientRect on measure, never on scroll). The one write is the
 * insertion of empty `aria-hidden` runway spacers between the scenes, removed again on destroy().
 */
export const CH = ["az", "r", "y", "tx", "ty", "tz", "fov", "roll", "spread", "glow", "warm", "key", "fog", "dust", "ev", "halo", "dock", "evStep", "holo", "phone", "warm2"];
const N_CH = CH.length;
const IDX = {};
CH.forEach(function (n, i) { IDX[n] = i; });
// Channels measured as a deviation from the home pose (scaled on mobile / reduced motion).
const GEO = { az: 1, r: 1, y: 1, tx: 1, ty: 1, tz: 1, fov: 1, roll: 1 };

const clamp = function (v, lo, hi) { return Math.min(hi, Math.max(lo, v)); };

/**
 * @param {object} cfg   CONFIG.story
 * @param {object} cine  CONFIG.cinematography (home pose, lateral, mobile)
 * @param {object} camCfg CONFIG.camera (home fov)
 */
export function createScrollStory(cfg, cine, camCfg) {
  const profile = { mobile: false, aspect: 16 / 9, reduced: false };
  const stopsCfg = cfg.stops;
  const n = stopsCfg.length;
  const xs = new Float64Array(n); // scroll px of every stop
  const vals = []; // vals[c] = Float64Array(n): channel c at each stop
  const tans = []; // tans[c] = Float64Array(n): spline tangents (per scroll px)
  for (let c = 0; c < N_CH; c++) { vals.push(new Float64Array(n)); tans.push(new Float64Array(n)); }

  const raw = []; // un-scaled key values per stop
  stopsCfg.forEach(function (s) { raw.push(cfg.keys[s.id]); });

  let runways = [];
  let els = null;
  let ro = null;
  let dirty = true;
  let maxScroll = 0;
  let vh = 800;
  let alive = false;
  let seg = 0; // last segment, sampling is nearly always incremental
  const listeners = [];

  /* ---------------------------------------------------------------- DOM */
  function find(sel) { return document.querySelector(sel); }

  function insertRunways() {
    const evidence = find('section[data-scene="evidence"]');
    const forgiveness = find('section[data-scene="forgiveness"]');
    const instagram = find('section[data-scene="instagram"]');
    const before = [evidence, forgiveness, instagram];
    runways = before.map(function (target, i) {
      const d = document.createElement("div");
      d.className = "ugh3d-runway";
      d.setAttribute("aria-hidden", "true");
      d.setAttribute("data-ugh3d-runway", String(i + 1));
      target.parentNode.insertBefore(d, target);
      return d;
    });
    applyRunwayHeights();
  }

  function applyRunwayHeights() {
    const h = profile.mobile ? cfg.runways.mobile : cfg.runways.desktop;
    runways.forEach(function (d, i) { d.style.setProperty("--ugh-rw", String(h[i])); });
  }

  function collect() {
    const e = {
      intro: find('section[data-scene="intro"]'),
      evidence: find('section[data-scene="evidence"]'),
      forgiveness: find('section[data-scene="forgiveness"]'),
      instagram: find('section[data-scene="instagram"]'),
      phone: find(".phone-stage"),
      runway1: runways[0], runway2: runways[1], runway3: runways[2]
    };
    return e.intro && e.evidence && e.forgiveness && e.instagram ? e : null;
  }

  /** One forced layout read. Never called from a scroll handler. */
  function measure() {
    vh = Math.max(1, window.innerHeight || document.documentElement.clientHeight || 1);
    const sy = window.scrollY || document.documentElement.scrollTop || 0;
    maxScroll = Math.max(0, document.documentElement.scrollHeight - vh);

    const top = {};
    const height = {};
    Object.keys(els).forEach(function (k) {
      const el = els[k];
      if (!el) return;
      const r = el.getBoundingClientRect();
      top[k] = r.top + sy;
      height[k] = r.height;
    });
    if (!(height.phone > 0)) { top.phone = top.instagram; height.phone = height.instagram || 0; } // hidden phone: use its section

    for (let i = 0; i < n; i++) {
      const at = stopsCfg[i].at;
      let y = 0;
      if (at.ref === "max") y = maxScroll;
      else if (at.ref !== "zero") {
        const T = top[at.ref] || 0;
        const H = height[at.ref] || 0;
        y = at.edge === "mid" ? T + H / 2 - vh / 2 : at.edge === "bottom" ? T + H - vh : T;
        y += (at.vh || 0) * vh;
      }
      xs[i] = y;
    }

    // Order + spacing: strictly increasing by at least `minGapPx`, first at 0, last at the end of the page.
    const gap = cfg.minGapPx;
    xs[0] = 0;
    xs[n - 1] = Math.max(maxScroll, gap * (n - 1));
    for (let i = n - 2; i >= 1; i--) xs[i] = Math.min(xs[i], xs[i + 1] - gap);
    for (let i = 1; i < n; i++) xs[i] = Math.max(xs[i], xs[i - 1] + gap);
    dirty = false;
    buildSpline();
  }

  /* ------------------------------------------------------- pose values */
  function convert() {
    const h = cine.home;
    const k = (profile.mobile ? cine.mobile.motionScale : 1) * (profile.reduced ? cfg.reducedAmplitude : 1);
    const lat = clamp(profile.aspect / cine.lateral.referenceAspect, cine.lateral.min, 1);
    const home = { az: h.az, r: h.r, y: h.y, ty: h.ty, tx: 0, tz: 0, fov: camCfg.fov, roll: 0 };
    for (let i = 0; i < n; i++) {
      const src = raw[i];
      for (let c = 0; c < N_CH; c++) {
        const name = CH[c];
        let v = src[name];
        if (GEO[name]) {
          const base = home[name];
          const f = name === "az" ? k * lat : k;
          v = base + (v - base) * f;
        }
        vals[c][i] = v;
      }
    }
  }

  function buildSpline() {
    convert();
    for (let c = 0; c < N_CH; c++) {
      const y = vals[c];
      const m = tans[c];
      const d = new Float64Array(n - 1);
      for (let i = 0; i < n - 1; i++) d[i] = (y[i + 1] - y[i]) / (xs[i + 1] - xs[i]);
      m[0] = 0; // ease out of the opening pose
      m[n - 1] = 0; // and into the closing one
      for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
      for (let i = 0; i < n - 1; i++) {
        if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
        const a = m[i] / d[i];
        const b = m[i + 1] / d[i];
        const s = a * a + b * b;
        if (s > 9) {
          const t = 3 / Math.sqrt(s);
          m[i] = t * a * d[i];
          m[i + 1] = t * b * d[i];
        }
      }
    }
  }

  function segmentOf(y) {
    let i = seg;
    if (i > n - 2) i = n - 2;
    while (i > 0 && y < xs[i]) i--;
    while (i < n - 2 && y >= xs[i + 1]) i++;
    seg = i;
    return i;
  }

  /** Fill `out` (array of N_CH numbers) with the pose at scroll position y. */
  function sample(y, out) {
    const yy = clamp(y, xs[0], xs[n - 1]);
    const i = segmentOf(yy);
    const h = xs[i + 1] - xs[i];
    const t = (yy - xs[i]) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    const h00 = 2 * t3 - 3 * t2 + 1;
    const h10 = t3 - 2 * t2 + t;
    const h01 = -2 * t3 + 3 * t2;
    const h11 = t3 - t2;
    for (let c = 0; c < N_CH; c++) {
      out[c] = h00 * vals[c][i] + h10 * h * tans[c][i] + h01 * vals[c][i + 1] + h11 * h * tans[c][i + 1];
    }
    return out;
  }

  function stopIndex(id) {
    for (let i = 0; i < n; i++) if (stopsCfg[i].id === id) return i;
    return -1;
  }

  /** Pose of a named stop (used by goToPreset). */
  function keyPose(id, out) {
    const i = stopIndex(id);
    if (i < 0) return null;
    for (let c = 0; c < N_CH; c++) out[c] = vals[c][i];
    return out;
  }

  function toU(y) {
    const yy = clamp(y, xs[0], xs[n - 1]);
    const i = segmentOf(yy);
    return i + (yy - xs[i]) / (xs[i + 1] - xs[i]);
  }

  function fromU(u) {
    const uu = clamp(u, 0, n - 1);
    const i = Math.min(n - 2, Math.floor(uu));
    return xs[i] + (uu - i) * (xs[i + 1] - xs[i]);
  }

  function sceneAt(y) {
    let best = 0;
    let bd = Infinity;
    for (let i = 0; i < n; i++) {
      const d = Math.abs(xs[i] - y);
      if (d < bd) { bd = d; best = i; }
    }
    return stopsCfg[best].scene;
  }

  /* -------------------------------------------------------------- life */
  function markDirty() {
    dirty = true;
    for (let i = 0; i < listeners.length; i++) listeners[i]();
  }

  const onResize = function () { markDirty(); };

  const api = {
    channels: CH,
    channelIndex: IDX,

    /** Insert runways, measure, start watching layout. @returns {boolean} false if the page lacks the expected sections */
    init() {
      if (alive) return true;
      if (!find('section[data-scene="evidence"]') || !find('section[data-scene="forgiveness"]') || !find('section[data-scene="instagram"]') || !find('section[data-scene="intro"]')) return false;
      insertRunways();
      els = collect();
      if (!els) { api.destroy(); return false; }
      alive = true;
      measure();
      window.addEventListener("resize", onResize, { passive: true });
      window.addEventListener("orientationchange", onResize, { passive: true });
      window.addEventListener("load", onResize, { once: true });
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (alive) markDirty(); });
      if (typeof ResizeObserver === "function") {
        ro = new ResizeObserver(onResize);
        ro.observe(document.body);
        const root = document.getElementById("experience-root");
        if (root) ro.observe(root);
      }
      return true;
    },

    destroy() {
      alive = false;
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
      if (ro) { ro.disconnect(); ro = null; }
      runways.forEach(function (d) { if (d.parentNode) d.parentNode.removeChild(d); });
      runways = [];
      listeners.length = 0;
    },

    isAlive() { return alive; },
    /** Called whenever the layout changed and a re-measure is pending (so an idle renderer can wake). */
    onDirty(fn) { listeners.push(fn); },
    isDirty() { return dirty; },

    /** Profile = viewport class + reduced motion. Cheap; rebuilds the spline. */
    setProfile(p) {
      const mobileChanged = !!p.mobile !== profile.mobile;
      profile.mobile = !!p.mobile;
      if (p.aspect > 0) profile.aspect = p.aspect;
      profile.reduced = !!p.reduced;
      if (!alive) return;
      if (mobileChanged) { applyRunwayHeights(); dirty = true; }
      if (dirty) measure(); else buildSpline();
    },

    /**
     * Re-measure if the layout changed, keeping the camera where it is in the STORY: the smoothed scroll
     * position is converted to a fractional stop index with the old geometry and back with the new one.
     * @returns {number} the smoothed scroll position to continue with
     */
    refresh(smoothedY) {
      if (!alive || !dirty) return smoothedY;
      const u = toU(smoothedY);
      measure();
      return fromU(u);
    },

    /** Clamped current scroll position in px. Cheap (no layout). */
    readY() {
      const y = window.scrollY || document.documentElement.scrollTop || 0;
      return clamp(y, 0, xs[n - 1]);
    },

    sample, keyPose, toU, fromU, sceneAt, stopIndex,

    getInfo() {
      const stops = [];
      for (let i = 0; i < n; i++) stops.push({ id: stopsCfg[i].id, scene: stopsCfg[i].scene, y: Math.round(xs[i]) });
      return { viewportHeight: vh, maxScroll: maxScroll, stops: stops, runways: runways.length, profile: Object.assign({}, profile) };
    }
  };
  return api;
}
