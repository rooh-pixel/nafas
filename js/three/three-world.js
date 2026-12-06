/**
 * three-world.js — the single shared renderer, scene, camera and loop.
 *
 * Created once by index.js. Owns: sizing, pixel-ratio cap, pause/resume,
 * reduced-motion mode, context-loss handling and disposal.
 * Knows nothing about the apology state machine.
 */
import * as THREE from "./three-import.js";
import { CONFIG } from "./three-config.js";
import { createLighting } from "./lighting.js";
import { createEnvironment } from "./environment.js";
import { createParticles } from "./particles.js";
import { createCameraDirector } from "./camera-director.js";

/**
 * @param {{canvas: HTMLCanvasElement, onContextLost?: Function, onContextRestored?: Function}} options
 * @throws if the WebGL context cannot be created (caller falls back to CSS).
 */
export function createWorld(options) {
  const canvas = options.canvas;
  const layer = canvas.parentElement || canvas;
  const cfg = CONFIG;

  const mqReduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  const mqMobile = window.matchMedia(cfg.mobile.mediaQuery);
  let reduced = mqReduce.matches;
  let mobile = mqMobile.matches;

  /* Renderer ----------------------------------------------------------- */
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true, // transparent: the CSS .ambient gradient stays visible beneath
    antialias: mobile ? cfg.renderer.antialias.mobile : cfg.renderer.antialias.desktop,
    powerPreference: mobile ? "low-power" : "high-performance",
    stencil: false
  });
  if (!renderer.getContext()) throw new Error("WebGL context unavailable");
  renderer.setClearColor(0x000000, 0);

  /* Scene + camera ----------------------------------------------------- */
  const scene = new THREE.Scene();
  scene.name = "ugh3d-scene";
  scene.fog = new THREE.FogExp2(cfg.colors.fog, cfg.fog.density);

  const camera = new THREE.PerspectiveCamera(cfg.camera.fov, 1, cfg.camera.near, cfg.camera.far);

  let disposed = false;
  let contextLost = false;
  let userRunning = true; // start()/stop() from the public API
  let hidden = document.hidden;
  let rafId = 0;
  let lastFrameTs = 0;
  let animTime = 0;
  let frames = 0;

  const lighting = createLighting(cfg.lighting);
  const environment = createEnvironment(cfg.environment, cfg.colors);
  const particles = createParticles(cfg.particles, cfg.colors);
  scene.add(lighting.group, environment.group, particles.points);
  particles.setMotion(reduced ? cfg.reducedMotion.driftScale : 1);

  // Phase 02: the director animates only while the loop is continuous; otherwise it snaps.
  const director = createCameraDirector(
    camera,
    cfg.camera,
    function (viewportChanged) {
      if (viewportChanged) applyViewport();
      requestRender();
    },
    {
      cinematography: cfg.cinematography,
      canAnimate: function () { return continuous(); },
      onPose: function (pose) { environment.setPose(pose); }
    }
  );
  director.init();

  /* Sizing -------------------------------------------------------------- */
  let width = 0;
  let height = 0;

  function pixelRatio() {
    const cap = mobile ? cfg.renderer.maxPixelRatio.mobile : cfg.renderer.maxPixelRatio.desktop;
    return Math.min(window.devicePixelRatio || 1, cap);
  }

  function applyViewport() {
    director.setViewport({ aspect: camera.aspect, mobile: mobile });
    const view = {
      aspect: camera.aspect,
      fov: camera.fov,
      cameraZ: cfg.cinematography.backdropReferenceZ, // size the backdrop for the farthest camera
      homeDistance: cfg.cinematography.home.r
    };
    environment.setView(view);
    particles.setViewport({
      bufferHeight: Math.round(height * renderer.getPixelRatio()),
      fov: camera.fov,
      aspect: camera.aspect,
      mobile: mobile
    });
  }

  function resize(force) {
    if (disposed) return;
    const w = Math.max(1, layer.clientWidth);
    const h = Math.max(1, layer.clientHeight);
    if (!force && w === width && h === height) return;
    width = w;
    height = h;
    renderer.setPixelRatio(pixelRatio());
    renderer.setSize(w, h, false); // CSS owns the displayed size
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    applyViewport();
    requestRender();
  }

  /* Loop ---------------------------------------------------------------- */
  function continuous() {
    return userRunning && !hidden && !reduced && !contextLost && !disposed;
  }

  function frameInterval() {
    return 1000 / (mobile ? cfg.renderer.maxFps.mobile : cfg.renderer.maxFps.desktop);
  }

  function tick(now) {
    rafId = 0;
    if (disposed || contextLost || hidden) return;

    if (continuous()) {
      const elapsed = now - lastFrameTs;
      if (elapsed < frameInterval() - 1) {
        rafId = requestAnimationFrame(tick); // too early: skip, do no work
        return;
      }
      const dt = Math.min(elapsed, 100) / 1000; // cap so a stall never jumps
      animTime += dt;
      lastFrameTs = now;
      particles.update(animTime);
      director.advance(dt); // Phase 02: scene tween + scroll parallax (never schedules a frame itself)
    }

    renderer.render(scene, camera);
    frames += 1;

    if (continuous()) rafId = requestAnimationFrame(tick);
  }

  /** Render one frame soon (used by on-demand mode, resize, camera moves). */
  function requestRender() {
    if (disposed || contextLost || hidden || rafId) return;
    rafId = requestAnimationFrame(tick);
  }

  function syncLoop() {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    lastFrameTs = performance.now();
    if (!disposed && !contextLost && !hidden && (userRunning || reduced)) requestRender();
  }

  /* Listeners ----------------------------------------------------------- */
  function onVisibility() {
    hidden = document.hidden;
    syncLoop(); // hidden: cancels the loop, nothing is scheduled
  }

  function applyReduced() {
    reduced = mqReduce.matches;
    particles.setMotion(reduced ? cfg.reducedMotion.driftScale : 1);
    if (reduced) director.settle(); // finish any move instantly, drop scroll parallax
    syncLoop();
  }

  function applyProfile() {
    mobile = mqMobile.matches;
    resize(true); // re-applies pixel-ratio cap and particle count
  }

  function onContextLost(e) {
    e.preventDefault(); // allows restoration
    contextLost = true;
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    if (options.onContextLost) options.onContextLost();
  }

  function onContextRestored() {
    contextLost = false;
    resize(true);
    syncLoop();
    if (options.onContextRestored) options.onContextRestored();
  }

  let resizeObserver = null;
  const onWindowResize = function () { resize(false); };
  if (typeof ResizeObserver === "function") {
    resizeObserver = new ResizeObserver(function () { resize(false); });
    resizeObserver.observe(layer);
  } else {
    window.addEventListener("resize", onWindowResize, { passive: true });
  }
  window.addEventListener("orientationchange", onWindowResize, { passive: true });
  document.addEventListener("visibilitychange", onVisibility);
  mqReduce.addEventListener("change", applyReduced);
  mqMobile.addEventListener("change", applyProfile);
  canvas.addEventListener("webglcontextlost", onContextLost);
  canvas.addEventListener("webglcontextrestored", onContextRestored);

  resize(true);
  syncLoop();

  /* Public (internal) surface — wrapped by index.js into window.Ugh3D ---- */
  return {
    THREE: THREE,
    scene: scene,
    renderer: renderer,
    camera: camera,
    director: director,

    start() {
      if (disposed) return false;
      userRunning = true;
      syncLoop();
      return true;
    },
    stop() {
      if (disposed) return false;
      userRunning = false;
      syncLoop();
      return true;
    },
    isRunning: () => !disposed && userRunning && !hidden && !reduced && !contextLost,
    requestRender: requestRender,

    getInfo() {
      return {
        threeRevision: THREE.REVISION,
        width: width,
        height: height,
        pixelRatio: renderer.getPixelRatio(),
        profile: mobile ? "mobile" : "desktop",
        reducedMotion: reduced,
        renderMode: continuous() ? "continuous" : "on-demand",
        particleCount: particles.getCount(),
        frames: frames,
        contextLost: contextLost,
        drawCalls: renderer.info.render.calls,
        cameraPreset: director.getPreset(),
        cameraMoving: director.isMoving()
      };
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
      if (resizeObserver) resizeObserver.disconnect();
      window.removeEventListener("resize", onWindowResize);
      window.removeEventListener("orientationchange", onWindowResize);
      document.removeEventListener("visibilitychange", onVisibility);
      mqReduce.removeEventListener("change", applyReduced);
      mqMobile.removeEventListener("change", applyProfile);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      canvas.removeEventListener("webglcontextrestored", onContextRestored);

      scene.traverse(function (obj) {
        if (obj.geometry) obj.geometry.dispose();
        const mats = obj.material ? (Array.isArray(obj.material) ? obj.material : [obj.material]) : [];
        mats.forEach(function (m) {
          if (m.map) m.map.dispose();
          m.dispose();
        });
      });
      scene.clear();
      renderer.dispose();
      renderer.forceContextLoss();
    }
  };
}
