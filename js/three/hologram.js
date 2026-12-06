/**
 * hologram.js — Phase 03, part 2: the forgiveness panel is built out of light.
 *
 * A cloud of gold particles starts scattered through the room, converges while the visitor scrolls
 * into the forgiveness scene (story channel `holo` 0 -> 1), snaps into the lattice of a floating
 * slab behind the protocol card, and holds it with a slow shimmer. The page's typewriter is told to
 * start only once the hologram has settled (see index.js), so the text appears ON a surface that
 * already exists instead of next to an empty box.
 *
 * Story beats it answers, all one-shot (never on the scroll path):
 *   ugh:rejection-step  {step}  -> a short shake + a shed of loose particles, then it settles again
 *   ugh:forgiven                -> the lattice brightens and lifts: the panel has been accepted
 *   ugh:reset                   -> back to the scattered cloud
 *
 * The slab never needs to match the DOM panel pixel for pixel: it is the light BEHIND the glass, so it
 * is deliberately wider and softer than the card, and it sits a little lower so its edge shows under the
 * panel's rounded bottom.
 */
import * as THREE from "./three-import.js";

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smoothstep = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/**
 * @param {object} o
 * @param {object} o.cfg    CONFIG.objects.hologram
 * @param {object} o.colors CONFIG.colors
 */
export function createHologram(o) {
  const cfg = o.cfg;
  const max = cfg.particles.desktop;
  const rng = makeRng(778812);

  // --- the lattice target: points on the surface of a thin rounded slab ------------
  const target = new Float32Array(max * 3);
  const scatter = new Float32Array(max * 3);
  const jitter = new Float32Array(max * 2); // per-particle phase + size
  const role = new Float32Array(max); // 0 = skin, 1 = edge (brighter)
  const sw = cfg.slab.w / 2;
  const sh = cfg.slab.h / 2;
  const sd = cfg.slab.d / 2;

  for (let i = 0; i < max; i++) {
    // distributed over the slab's front face with a thin shell behind it, so the panel has volume
    let x = (rng() * 2 - 1) * sw;
    let y = (rng() * 2 - 1) * sh;
    const edge = Math.min(sw - Math.abs(x), sh - Math.abs(y));
    const onEdge = edge < 0.16;
    role[i] = onEdge ? 1 : 0;
    // corners are rounded: pull the extreme points in
    if (Math.abs(x) > sw * 0.86 && Math.abs(y) > sh * 0.72) {
      x *= 0.86;
      y *= 0.72;
    }
    const z = (rng() * 2 - 1) * sd * (onEdge ? 1 : 0.6);
    target[i * 3] = x;
    target[i * 3 + 1] = y;
    target[i * 3 + 2] = z;

    // scattered start: a wide, shallow volume around the camera path
    scatter[i * 3] = (rng() * 2 - 1) * cfg.scatter.x;
    scatter[i * 3 + 1] = (rng() * 2 - 1) * cfg.scatter.y;
    scatter[i * 3 + 2] = (rng() * 2 - 1) * cfg.scatter.z;

    jitter[i * 2] = rng() * Math.PI * 2;
    jitter[i * 2 + 1] = 0.45 + rng() * 1.1;
  }

  const pos = new Float32Array(max * 3);
  const alpha = new Float32Array(max);
  const size = new Float32Array(max);
  for (let i = 0; i < max; i++) size[i] = jitter[i * 2 + 1];

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("aAlpha", new THREE.BufferAttribute(alpha, 1));
  geo.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
  geo.setDrawRange(0, max);

  const mat = new THREE.ShaderMaterial({
    vertexShader: `
      attribute float aAlpha;
      attribute float aSize;
      uniform float uScale;
      uniform float uMaxPx;
      varying float vAlpha;
      void main() {
        vAlpha = aAlpha;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(uScale * (0.021 * aSize) / -mv.z, 1.0, uMaxPx);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform vec3 uEdge;
      uniform float uBright;
      varying float vAlpha;
      void main() {
        vec2 d = gl_PointCoord - vec2(0.5);
        float r = dot(d, d);
        if (r > 0.25) discard;
        float soft = 1.0 - smoothstep(0.03, 0.25, r);
        vec3 c = mix(uColor, uEdge, 0.35);
        gl_FragColor = vec4(c * uBright, vAlpha * soft);
        #include <colorspace_fragment>
      }
    `,
    uniforms: {
      uScale: { value: 600 },
      uMaxPx: { value: 26 },
      uColor: { value: new THREE.Color(cfg.color.cool) },
      uEdge: { value: new THREE.Color(cfg.color.warm) },
      uBright: { value: 1 }
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });

  const points = new THREE.Points(geo, mat);
  points.name = "ugh3d-hologram";
  points.frustumCulled = false;
  points.renderOrder = 2;

  const group = new THREE.Group();
  group.name = "ugh3d-hologram-group";
  group.add(points);

  // A hairline rim around the settled slab: the "screen edge" of the projection.
  const rimGeo = new THREE.BufferGeometry();
  const rimPts = new Float32Array(4 * 6 * 2);
  let o2 = 0;
  const corners = [
    [-sw, sh], [sw, sh], [sw, -sh], [-sw, -sh]
  ];
  for (let i = 0; i < 4; i++) {
    const a = corners[i];
    const b = corners[(i + 1) % 4];
    // 6 segments per edge so the line reads as a projected edge, not a straight stick
    for (let s = 0; s < 6; s++) {
      const t0 = s / 6;
      const t1 = (s + 1) / 6;
      rimPts[o2++] = a[0] + (b[0] - a[0]) * t0;
      rimPts[o2++] = a[1] + (b[1] - a[1]) * t0;
      rimPts[o2++] = 0;
      rimPts[o2++] = a[0] + (b[0] - a[0]) * t1;
      rimPts[o2++] = a[1] + (b[1] - a[1]) * t1;
      rimPts[o2++] = 0;
    }
  }
  rimGeo.setAttribute("position", new THREE.BufferAttribute(rimPts, 3));
  const rimMat = new THREE.LineBasicMaterial({
    color: o.colors.goldSoft,
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const rim = new THREE.LineSegments(rimGeo, rimMat);
  rim.name = "ugh3d-hologram-rim";
  group.add(rim);

  // Soft inner glow: a plane with a radial gradient, so the settled panel has a body.
  const glowTex = radialTexture();
  const glowMat = new THREE.MeshBasicMaterial({
    map: glowTex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), glowMat);
  glow.name = "ugh3d-hologram-glow";
  glow.position.z = -0.02;
  glow.scale.set(cfg.slab.w * 1.18, cfg.slab.h * 1.35, 1);
  group.add(glow);

  /* ------------------------------------------------------------------
     State
     ------------------------------------------------------------------ */
  const st = {
    k: 0, // smoothed convergence 0..1 (follows the story channel)
    kTarget: 0,
    shake: 0, // 0..1 decaying
    shed: 0, // 0..1 decaying
    bright: 1, // extra brightness (forgiven accent)
    brightTarget: 1,
    lift: 0, // extra height (forgiven accent)
    elapsed: 0,
    reduced: false
  };

  let count = max;
  const frame = { x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 1, rx: 1, ry: 0, rz: 0, ux: 0, uy: 1, uz: 0 };

  function copyFrame(f) {
    frame.x = f.x; frame.y = f.y; frame.z = f.z;
    frame.fx = f.fx; frame.fy = f.fy; frame.fz = f.fz;
    frame.rx = f.rx; frame.ry = f.ry; frame.rz = f.rz;
    frame.ux = f.ux; frame.uy = f.uy; frame.uz = f.uz;
  }

  /**
   * @param {object} camFrame director.getFrame()
   * @param {number} holo     story channel holo (0..1)
   * @param {number} dt       seconds
   */
  function update(camFrame, holo, dt) {
    dt = typeof dt === "number" && Number.isFinite(dt) ? dt : 0;
    copyFrame(camFrame);
    st.elapsed += st.reduced ? 0 : dt;

    // convergence: ease toward the channel, never snap (a fast scrollbar drag still reads as a gather)
    const g = cfg.gather;
    const hv = typeof holo === "number" && Number.isFinite(holo) ? holo : 0;
    st.kTarget = smoothstep(g.start, g.end, clamp(hv, 0, 1));
    if (st.reduced) st.k = st.kTarget;
    else st.k += (st.kTarget - st.k) * (1 - Math.exp(-5.5 * dt));

    if (st.shake > 0) st.shake = st.reduced ? 0 : Math.max(0, st.shake - dt / cfg.shake.decay);
    if (st.shed > 0) st.shed = st.reduced ? 0 : Math.max(0, st.shed - dt / cfg.shed.life);
    st.bright += (st.brightTarget - st.bright) * (st.reduced ? 1 : 1 - Math.exp(-3.2 * dt));

    const k = st.k;
    if (k <= 0.001) {
      points.visible = false;
      rim.visible = false;
      glow.visible = false;
      return;
    }

    // slab centre in world space: camera-relative, so it always sits behind the protocol card
    const cy = cfg.slab.y + (k - 1) * -0.6 + (st.bright - 1) * cfg.forgiven.rise;
    const cz = cfg.slab.z;
    const cx = 0;
    // camera-relative -> world (`cz` is negative: in front of the camera)
    const bx = frame.x + frame.rx * cx + frame.ux * cy + frame.fx * cz;
    const by = frame.y + frame.ry * cx + frame.uy * cy + frame.fy * cz;
    const bz = frame.z + frame.rz * cx + frame.uz * cy + frame.fz * cz;

    const shakeT = st.shake * st.shake;
    const shx = Math.sin(st.elapsed * cfg.shake.freq) * cfg.shake.amp * shakeT;
    const shy = Math.cos(st.elapsed * cfg.shake.freq * 1.17) * cfg.shake.amp * 0.7 * shakeT;

    points.visible = true;
    points.position.set(0, 0, 0);

    // the particles are written in world space; the rim/glow follow the slab centre
    const n = Math.round(count * clamp(0.25 + 0.75 * k, 0, 1));
    const sway = st.reduced ? 0 : cfg.idleSway;
    const wob = st.reduced ? 0 : st.elapsed;

    for (let i = 0; i < n; i++) {
      const jx = jitter[i * 2];
      const js = jitter[i * 2 + 1];
      const isEdge = role[i] > 0.5;

      // target in slab space -> world
      let tx = target[i * 3];
      let ty = target[i * 3 + 1];
      let tz = target[i * 3 + 2];
      if (sway) {
        tx += Math.sin(wob * 0.7 + jx) * sway;
        ty += Math.cos(wob * 0.53 + jx * 1.7) * sway;
      }
      // scattered position, drifting slowly
      const sx = scatter[i * 3] + Math.sin(wob * 0.22 + jx) * (st.reduced ? 0 : 0.35);
      const sy = scatter[i * 3 + 1] + Math.cos(wob * 0.19 + jx * 1.3) * (st.reduced ? 0 : 0.28);
      const sz = scatter[i * 3 + 2];

      // shed: on a rejection some particles come loose and fall away
      const loose = st.shed > 0 && js > 1.15 ? st.shed : 0;

      const e = k * k * (3 - 2 * k); // convergence easing
      const px = sx + (tx - sx) * e;
      const py = sy + (ty - sy) * e - loose * 1.4;
      const pz = sz + (tz - sz) * e - loose * 0.9;

      pos[i * 3] = bx + frame.rx * (px + shx) + frame.ux * (py + shy) + frame.fx * pz;
      pos[i * 3 + 1] = by + frame.ry * (px + shx) + frame.uy * (py + shy) + frame.fy * pz;
      pos[i * 3 + 2] = bz + frame.rz * (px + shx) + frame.uz * (py + shy) + frame.fz * pz;

      // alpha: the cloud is faint while scattered, the settled lattice is crisp
      const settle = smoothstep(0.55, 1, k);
      const base = (0.18 + 0.5 * k) * (isEdge ? 1.25 : 0.85);
      const twinkle = st.reduced ? 0 : 0.85 + 0.15 * Math.sin(wob * 2.1 + jx * 3);
      alpha[i] = clamp(base * (0.55 + 0.45 * settle) * twinkle * (1 - loose * 0.8) * st.bright, 0, 1);
      size[i] = js * (0.8 + 0.5 * settle);
    }

    geo.setDrawRange(0, n);
    geo.attributes.position.needsUpdate = true;
    geo.attributes.aAlpha.needsUpdate = true;
    geo.attributes.aSize.needsUpdate = true;

    // rim + glow: only meaningful once the panel has essentially settled
    const settle = smoothstep(0.72, 1, k);
    rim.visible = settle > 0.01;
    glow.visible = settle > 0.01;
    if (rim.visible) {
      rim.position.set(bx, by, bz);
      rim.quaternion.copy(
        quatFromBasis(tmpQ, frame.rx, frame.ry, frame.rz, frame.ux, frame.uy, frame.uz, -frame.fx, -frame.fy, -frame.fz)
      );
      rimMat.opacity = clamp(0.34 * settle * (st.bright - 0.4), 0, 1);
      glow.position.set(bx, by, bz);
      glow.quaternion.copy(rim.quaternion);
      glowMat.opacity = clamp(0.16 * settle * st.bright, 0, 1);
    }
    mat.uniforms.uBright.value = st.bright;
  }

  const tmpQ = new THREE.Quaternion();

  function setViewport(v) {
    count = v.mobile ? cfg.particles.mobile : cfg.particles.desktop;
    mat.uniforms.uScale.value = v.bufferHeight / (2 * Math.tan((v.fov * Math.PI) / 360));
  }

  function setReduced(flag) {
    st.reduced = !!flag;
  }

  /** One-shot: a rejection step shakes the panel and knocks a few particles loose. */
  function reject(step) {
    if (st.reduced) return false;
    st.shake = Math.min(1, 0.6 + 0.1 * (Number(step) || 1));
    st.shed = 1;
    st.brightTarget = 0.82;
    // recover after a beat
    setTimeout(function () { st.brightTarget = 1; }, 900);
    return true;
  }

  /** One-shot: forgiveness brightens and lifts the panel. */
  function forgive() {
    st.brightTarget = cfg.forgiven.brighten;
    return true;
  }

  function reset() {
    st.shake = 0;
    st.shed = 0;
    st.bright = 1;
    st.brightTarget = 1;
    return true;
  }

  function getState() {
    return {
      convergence: Math.round(st.k * 100) / 100,
      target: Math.round(st.kTarget * 100) / 100,
      count: geo.drawRange.count,
      shake: Math.round(st.shake * 100) / 100,
      bright: Math.round(st.bright * 100) / 100,
      visible: points.visible
    };
  }

  function dispose() {
    geo.dispose();
    mat.dispose();
    rimGeo.dispose();
    rimMat.dispose();
    glowMat.map && glowMat.map.dispose();
    glowMat.dispose();
    glow.geometry.dispose();
  }

  return { group, points, update, setViewport, setReduced, reject, forgive, reset, getState, dispose };
}

/* -------------------------------------------------------------------- */
function quatFromBasis(q, xx, xy, xz, yx, yy, yz, zx, zy, zz) {
  const m = new THREE.Matrix4();
  m.set(xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0, 0, 0, 0, 1);
  return q.setFromRotationMatrix(m);
}

function radialTexture() {
  const s = 128;
  const c = document.createElement("canvas");
  c.width = c.height = s;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0, "rgba(231,204,160,0.55)");
  g.addColorStop(0.55, "rgba(231,204,160,0.16)");
  g.addColorStop(1, "rgba(231,204,160,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeRng(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
