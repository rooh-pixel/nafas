/**
 * js/three/index.js — Bootstrap + public API (`window.Ugh3D`).
 *
 * Loaded as <script type="module">. This file deliberately has NO static
 * import of Three.js: a failed CDN download would otherwise kill the module
 * before any fallback code could run. The 3D world is pulled in with a
 * dynamic import() inside try/catch instead.
 *
 * Contract: docs/05-INTEGRATION-CONTRACT.md. This layer never reads or
 * mutates experience state. Phase 02 listens to the documented `ugh:*` events
 * (see choreography.js) and only moves the 3D camera / depth props.
 * It dispatches only the optional `ugh:3d-ready`.
 */
import { CONFIG } from "./three-config.js"; // pure data, no Three.js
import { createChoreographer } from "./choreography.js"; // listens to ugh:* events, no Three.js

const API_VERSION = CONFIG.apiVersion; // "1.1.0-phase02"
const root = document.documentElement;
const choreography = createChoreographer(); // starts listening now: `intro` is announced before 3D is ready

let status = "initializing"; // initializing | ready | fallback | disposed
let world = null;
let settle;
const readyPromise = new Promise(function (resolve) { settle = resolve; });
let warned = false;

function warnOnce(message, err) {
  if (warned) return;
  warned = true;
  console.warn("[Ugh3D] " + message + " — continuing with the CSS background." + (err ? " (" + (err.message || err) + ")" : ""));
}

function enterFallback(reason, err) {
  if (status === "fallback" || status === "disposed") return;
  status = "fallback";
  warnOnce(reason, err);
  root.classList.remove("ugh3d-active");
  root.classList.add("ugh3d-fallback");
  choreography.destroy();
  const layer = document.querySelector(".ugh3d-layer");
  if (layer && layer.parentNode) layer.parentNode.removeChild(layer);
  if (world) { try { world.dispose(); } catch (e) { /* already failing */ } world = null; }
  settle(null);
}

function webglAvailable() {
  try {
    const probe = document.createElement("canvas");
    const gl = probe.getContext("webgl2") || probe.getContext("webgl");
    if (!gl) return false;
    const lose = gl.getExtension("WEBGL_lose_context");
    if (lose) lose.loseContext(); // release the probe context immediately
    return true;
  } catch (e) {
    return false;
  }
}

function boot() {
  const canvas = document.getElementById("three-canvas");
  if (!canvas) { enterFallback("#three-canvas not found"); return; }
  // Cheap pre-check: skip the ~1 MB library download if WebGL cannot work.
  if (!webglAvailable()) { enterFallback("WebGL is unavailable"); return; }

  import("./three-world.js")
    .then(function (mod) {
      if (status !== "initializing") return;
      world = mod.createWorld({
        canvas: canvas,
        onContextLost: function () {
          root.classList.add("ugh3d-context-lost");
        },
        onContextRestored: function () {
          root.classList.remove("ugh3d-context-lost");
        }
      });
      choreography.attach(world.director); // before the first frame: camera starts at the intro pose
      status = "ready";
      root.classList.add("ugh3d-active");
      const layer = canvas.parentElement;
      if (layer) layer.classList.add("is-ready");
      settle(api);
      window.dispatchEvent(new CustomEvent("ugh:3d-ready"));
    })
    .catch(function (err) {
      enterFallback("3D layer could not start", err);
    });
}

/** Run after the DOM experience has loaded and the browser is idle. */
function scheduleBoot() {
  const go = function () {
    if (typeof requestIdleCallback === "function") requestIdleCallback(boot, { timeout: 1500 });
    else setTimeout(boot, 200);
  };
  if (document.readyState === "complete") go();
  else window.addEventListener("load", go, { once: true });
}

const num = function (v) { return typeof v === "number" && Number.isFinite(v); };

/**
 * Public API. Methods are safe to call at any time: before the world is
 * ready (or after fallback/dispose) getters return null and actions return false.
 */
const api = {
  /** API version string. */
  version: API_VERSION,
  /** "initializing" | "ready" | "fallback" | "disposed" */
  get status() { return status; },
  /** @returns {boolean} true once the world is running. */
  isReady() { return status === "ready"; },
  /** @returns {Promise<object|null>} resolves with window.Ugh3D when ready, or null on fallback. Never rejects. */
  whenReady() { return readyPromise; },

  /** @returns {THREE.Scene|null} the single shared scene. Add/remove objects freely; do not replace it. */
  getScene() { return world ? world.scene : null; },
  /** @returns {THREE.WebGLRenderer|null} */
  getRenderer() { return world ? world.renderer : null; },
  /** @returns {THREE.PerspectiveCamera|null} Prefer the setCamera* methods to move it. */
  getCamera() { return world ? world.camera : null; },
  /** @returns {object|null} the pinned Three.js module namespace (avoids a second import in later phases). */
  getThree() { return world ? world.THREE : null; },

  /** Resume continuous rendering (default state). @returns {boolean} */
  start() { return world ? world.start() : false; },
  /** Pause continuous rendering (canvas keeps its last frame). @returns {boolean} */
  stop() { return world ? world.stop() : false; },
  /** @returns {boolean} true only while frames are being produced continuously. */
  isRunning() { return world ? world.isRunning() : false; },
  /** Render one frame soon. Needed after changing scene objects while stopped or in reduced-motion mode. */
  requestRender() { if (world) world.requestRender(); },

  /** @param {number} x @param {number} y @param {number} z world units. @returns {boolean} false if invalid/not ready */
  setCameraPosition(x, y, z) { return world && num(x) && num(y) && num(z) ? world.director.setPosition(x, y, z) : false; },
  /** @param {number} x @param {number} y @param {number} z look-at point. @returns {boolean} */
  setCameraTarget(x, y, z) { return world && num(x) && num(y) && num(z) ? world.director.setTarget(x, y, z) : false; },
  /** @param {number} degrees vertical FOV, clamped to 10–100. @returns {boolean} */
  setCameraFov(degrees) { return world && num(degrees) ? world.director.setFov(degrees) : false; },
  /** Return camera position, target and FOV to the configured defaults. @returns {boolean} */
  resetCamera() { if (!world) return false; world.director.reset(); return true; },
  /** @returns {{position:{x,y,z}, target:{x,y,z}, fov:number, aspect:number}|null} copy of the camera state */
  getCameraState() { return world ? world.director.getState() : null; },

  /**
   * Phase 02. Move the camera to a named preset: "intro" | "evidence" | "forgiveness" | "success" | "instagram".
   * Same preset twice is a no-op unless options.force. options.instant snaps. Snaps automatically
   * under reduced motion, in a hidden tab, or after stop(). @returns {boolean} false if unknown / not ready
   */
  goToPreset(name, options) {
    if (!world) return false;
    const o = options || {};
    return world.director.play(name, { instant: !!o.instant, force: !!o.force });
  },
  /** Phase 02. @returns {string[]} preset names (available before ready). */
  getPresets() { return Object.keys(CONFIG.cinematography.scenes); },
  /** Phase 02. @returns {string|null} active preset, or null (not ready / manual camera). */
  getCurrentPreset() { return world ? world.director.getPreset() : null; },
  /** Phase 02. @returns {boolean} true while a preset move or scroll parallax is in progress. */
  isCameraMoving() { return world ? world.director.isMoving() : false; },

  /** @returns {object|null} diagnostics: size, pixelRatio, profile, renderMode, particleCount, frames, drawCalls… */
  getInfo() { return world ? world.getInfo() : null; },

  /** Stop rendering, free GPU resources, remove the canvas and restore the CSS background. Irreversible. */
  dispose() {
    if (status === "disposed") return;
    const wasReady = status === "ready";
    choreography.destroy();
    if (world) { world.dispose(); world = null; }
    const layer = document.querySelector(".ugh3d-layer");
    if (layer && layer.parentNode) layer.parentNode.removeChild(layer);
    root.classList.remove("ugh3d-active", "ugh3d-context-lost");
    root.classList.add("ugh3d-fallback");
    status = "disposed";
    if (!wasReady) settle(null);
  }
};

if (!window.Ugh3D) {
  Object.freeze(api);
  window.Ugh3D = api;
  scheduleBoot();
}
