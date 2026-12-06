/**
 * camera-director.js — camera positioning primitives (Phase 01) plus named
 * scene presets, tweening and transient scroll parallax (Phase 02).
 *
 * No Three.js import: it only needs an object with `position.set()` and
 * `lookAt()`. All movement is JS-driven on the 3D camera; nothing here touches
 * the DOM, so it cannot conflict with GSAP-owned transforms.
 *
 * Pose = spherical around the look-at point:
 *   az (rad)  camera azimuth, + = camera to the right
 *   r         horizontal distance (dolly)
 *   y         camera height, ty = look-at height
 *   spread / glow  depth-prop layout + brightness (consumed via onPose)
 *
 * Frame rules (important for the render loop in three-world.js):
 *   - `advance(dt)` is called from inside the frame callback and NEVER calls
 *     onChange (that would schedule a second rAF).
 *   - everything else (setters, play, reset) calls onChange so on-demand
 *     (reduced-motion / stopped) rendering repaints.
 */
const DEG = Math.PI / 180;

const EASE = {
  outCubic: (u) => 1 - Math.pow(1 - u, 3),
  outQuart: (u) => 1 - Math.pow(1 - u, 4),
  inOutCubic: (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2),
  inOutSine: (u) => -(Math.cos(Math.PI * u) - 1) / 2
};

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const KEYS = ["az", "r", "y", "tx", "ty", "tz", "spread", "glow"];
const copyPose = (p) => ({ az: p.az, r: p.r, y: p.y, tx: p.tx, ty: p.ty, tz: p.tz, spread: p.spread, glow: p.glow });

/**
 * @param {object} camera  anything with position.set(x,y,z) and lookAt(x,y,z)
 * @param {object} cfg     CONFIG.camera
 * @param {Function} onChange  (viewportChanged?: boolean) => void
 * @param {{cinematography?: object, canAnimate?: () => boolean, onPose?: (pose:object) => void}} [opts]
 */
export function createCameraDirector(camera, cfg, onChange, opts) {
  opts = opts || {};
  const cine = opts.cinematography || null;
  const canAnimate = opts.canAnimate || function () { return false; };
  const onPose = opts.onPose || function () {};

  const pos = { x: cfg.position.x, y: cfg.position.y, z: cfg.position.z };
  const tgt = { x: cfg.target.x, y: cfg.target.y, z: cfg.target.z };
  const finite = (...n) => n.every((v) => typeof v === "number" && Number.isFinite(v));

  const vp = { aspect: 16 / 9, mobile: false };
  let cur = poseFromVectors(pos, tgt, 1, 1);
  let tween = null;
  let presetName = null;
  let manual = false; // true after setPosition/setTarget until the next preset

  const scroll = { value: 0, target: 0, lastP: null, dirty: false, idle: 0, provider: null };

  function poseFromVectors(p, t, spread, glow) {
    const dx = p.x - t.x;
    const dz = p.z - t.z;
    return { az: Math.atan2(dx, dz), r: Math.hypot(dx, dz), y: p.y, tx: t.x, ty: t.y, tz: t.z, spread: spread, glow: glow };
  }

  /** Pose -> camera. Never notifies. */
  function writeCamera() {
    const off = manual ? 0 : scroll.value;
    pos.x = cur.tx + cur.r * Math.sin(cur.az);
    pos.y = cur.y + off;
    pos.z = cur.tz + cur.r * Math.cos(cur.az);
    tgt.x = cur.tx;
    tgt.y = cur.ty + off;
    tgt.z = cur.tz;
    camera.position.set(pos.x, pos.y, pos.z);
    camera.lookAt(tgt.x, tgt.y, tgt.z);
  }

  /** Manual setters write pos/tgt directly (Phase 01 behaviour). */
  function applyManual() {
    camera.position.set(pos.x, pos.y, pos.z);
    camera.lookAt(tgt.x, tgt.y, tgt.z);
    onChange();
  }

  function enterManual() {
    tween = null;
    manual = true;
    presetName = null;
    // Manual camera control suspends scroll parallax. Clear any in-flight
    // offset so isMoving() cannot remain true while advance() is disabled.
    scroll.value = 0;
    scroll.target = 0;
    scroll.dirty = false;
    scroll.idle = 0;
    scroll.lastP = scroll.provider ? clamp(scroll.provider(), 0, 1) : null;
  }

  /** Preset -> concrete pose for the current viewport/profile. */
  function resolve(name, which) {
    const s = cine.scenes[name];
    const src = which === "from" ? Object.assign({}, s, s.from) : s;
    const h = cine.home;
    const k = vp.mobile ? cine.mobile.motionScale : 1;
    const lat = clamp(vp.aspect / cine.lateral.referenceAspect, cine.lateral.min, 1);
    return {
      az: (h.az + (src.az - h.az) * k * lat) * DEG,
      r: h.r + (src.r - h.r) * k,
      y: h.y + (src.y - h.y) * k,
      tx: 0,
      ty: h.ty + (src.ty - h.ty) * k,
      tz: 0,
      spread: src.spread,
      glow: src.glow
    };
  }

  function durationOf(name) {
    return cine.scenes[name].duration * (vp.mobile ? cine.mobile.durationScale : 1);
  }

  function scrollMax() {
    return vp.mobile ? cine.scroll.max.mobile : cine.scroll.max.desktop;
  }

  const api = {
    /* ----- Phase 01 primitives (behaviour unchanged) ----- */
    setPosition(x, y, z) {
      if (!finite(x, y, z)) return false;
      enterManual();
      pos.x = x; pos.y = y; pos.z = z;
      applyManual();
      return true;
    },
    setTarget(x, y, z) {
      if (!finite(x, y, z)) return false;
      enterManual();
      tgt.x = x; tgt.y = y; tgt.z = z;
      applyManual();
      return true;
    },
    setFov(deg) {
      if (!finite(deg)) return false;
      camera.fov = Math.min(cfg.fovMax, Math.max(cfg.fovMin, deg));
      camera.updateProjectionMatrix();
      onChange(true); // fov change also affects point-size scale
      return true;
    },
    reset() {
      tween = null;
      manual = false;
      presetName = null;
      scroll.value = scroll.target = 0;
      Object.assign(pos, cfg.position);
      Object.assign(tgt, cfg.target);
      cur = poseFromVectors(pos, tgt, 1, 1);
      onPose(cur);
      camera.fov = cfg.fov;
      camera.updateProjectionMatrix();
      writeCamera();
      onChange(true);
    },
    getState() {
      return {
        position: { x: pos.x, y: pos.y, z: pos.z },
        target: { x: tgt.x, y: tgt.y, z: tgt.z },
        fov: camera.fov,
        aspect: camera.aspect,
        // Phase 02 (additive)
        preset: presetName,
        moving: api.isMoving()
      };
    },
    /** Initial placement, no change notification. */
    init() {
      camera.position.set(pos.x, pos.y, pos.z);
      camera.lookAt(tgt.x, tgt.y, tgt.z);
    },

    /* ----- Phase 02 ----- */
    getPresetNames() {
      return cine ? Object.keys(cine.scenes) : [];
    },
    getPreset() {
      return presetName;
    },
    isMoving() {
      return !!tween || Math.abs(scroll.value) > 2e-3 || Math.abs(scroll.target) > 2e-3;
    },

    /**
     * Move to a named preset. Idempotent (same preset again = no restart) unless
     * `force`. Snaps (one render) when instant is requested, the duration is 0,
     * or the world cannot animate right now (reduced motion, hidden tab, stopped).
     * @param {string} name
     * @param {{instant?: boolean, fromStart?: boolean, force?: boolean}} [o]
     * @returns {boolean} false if unknown preset / no cinematography config
     */
    play(name, o) {
      if (!cine || typeof name !== "string" || !Object.prototype.hasOwnProperty.call(cine.scenes, name)) return false;
      o = o || {};
      if (!o.force && !o.fromStart && !manual && presetName === name) return true;

      if (manual) {
        cur = poseFromVectors(pos, tgt, cur.spread, cur.glow);
        manual = false;
        scroll.value = scroll.target = 0;
        scroll.dirty = false;
        scroll.idle = 0;
        scroll.lastP = scroll.provider ? clamp(scroll.provider(), 0, 1) : null;
      }
      presetName = name;

      const to = resolve(name);
      const dur = durationOf(name);
      const instant = !!o.instant || dur <= 0 || !canAnimate();

      if (instant) {
        cur = to;
        tween = null;
      } else {
        if (o.fromStart) cur = resolve(name, "from"); // jump to the start frame, then move
        tween = {
          from: copyPose(cur),
          to: to,
          t: 0,
          dur: dur,
          ease: EASE[cine.scenes[name].ease] || EASE.inOutCubic
        };
      }
      writeCamera();
      onPose(cur);
      onChange();
      return true;
    },

    /**
     * Per-frame update. dt in seconds. Does NOT notify (the caller is already
     * inside the frame). @returns {boolean} true if the camera moved.
     */
    advance(dt) {
      if (!cine || manual) return false;
      let changed = false;

      if (tween) {
        tween.t += dt;
        const u = clamp(tween.t / tween.dur, 0, 1);
        const e = tween.ease(u);
        for (let i = 0; i < KEYS.length; i++) {
          const k = KEYS[i];
          cur[k] = tween.from[k] + (tween.to[k] - tween.from[k]) * e;
        }
        if (u >= 1) {
          cur = copyPose(tween.to);
          tween = null;
        }
        onPose(cur);
        changed = true;
      }

      const sc = cine.scroll;
      if (sc.enabled) {
        if (scroll.dirty && scroll.provider) {
          const p = clamp(scroll.provider(), 0, 1);
          if (scroll.lastP !== null) {
            const m = scrollMax();
            scroll.target = clamp(scroll.target - (p - scroll.lastP) * sc.gain, -m, m);
          }
          scroll.lastP = p;
          scroll.dirty = false;
          scroll.idle = 0;
        } else {
          scroll.idle += dt;
          if (scroll.idle > sc.hold && scroll.target !== 0) {
            scroll.target *= Math.exp(-dt * sc.decay);
            if (Math.abs(scroll.target) < 2e-3) scroll.target = 0;
          }
        }
        const d = scroll.target - scroll.value;
        if (d !== 0) {
          if (Math.abs(d) > 1e-3) scroll.value += d * (1 - Math.exp(-sc.response * dt));
          else scroll.value = scroll.target;
          changed = true;
        }
      }

      if (changed) writeCamera();
      return changed;
    },

    /** Finish any move instantly and drop scroll parallax (reduced motion). No notification. */
    settle() {
      if (!cine) return;
      if (tween) {
        cur = copyPose(tween.to);
        tween = null;
      }
      scroll.value = scroll.target = 0;
      scroll.dirty = false;
      if (!manual) {
        writeCamera();
        onPose(cur);
      }
    },

    /** Viewport/profile changed: re-resolve the active preset (no animation). No notification. */
    setViewport(v) {
      vp.aspect = v.aspect > 0 ? v.aspect : vp.aspect;
      vp.mobile = !!v.mobile;
      if (!cine || manual || !presetName) return;
      const to = resolve(presetName);
      if (tween) tween.to = to;
      else cur = to;
      if (!tween) {
        writeCamera();
        onPose(cur);
      }
    },

    /** Scroll progress provider: () => 0..1. Read at most once per frame, only after a scroll event. */
    setScrollSource(fn) {
      scroll.provider = typeof fn === "function" ? fn : null;
      scroll.lastP = scroll.provider ? clamp(scroll.provider(), 0, 1) : null;
      scroll.dirty = false;
    },
    markScrollDirty() {
      scroll.dirty = true;
    }
  };
  return api;
}
