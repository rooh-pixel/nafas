/**
 * evidence-cards.js — Phase 03, part 1: the three evidence cards as REAL objects.
 *
 * Three rounded, bevelled card meshes fly through the camera path. Each has its own flight (see
 * CONFIG.objects.evidence.flights): they enter from different corners and depths, turn, sweep past the
 * camera and leave the frame — and the third one dissolves into particles on its way out.
 *
 * Everything is a function of the scroll: the story channel `evStep` runs 0 -> 3 across the evidence
 * section, and the key table in the config says, for every point of that range, where each card is, how
 * sharp it is, how lit it is, how much of it has come loose as particles, and how much of the old
 * evidence environment is still visible. Scrolling back plays it backwards, exactly.
 *
 * Camera-relative placement: the cards are placed in the camera's own basis (right / up / forward) every
 * frame, so a flight reads the same on any viewport and the cards never miss the shot while the camera is
 * still gliding between poses. `scale` in a flight pose is the size multiplier; `tilt` turns the card
 * away from the viewer, `roll` banks it.
 *
 * The Persian text is NOT a texture: each card owns a DOM overlay (overlay-anchor.js) that is glued to
 * the projected card. The texture (card-texture.js) carries the card stock and a faint printed ghost of
 * the quote so the object reads as a printed card, while the crisp, selectable text sits on top.
 */
import * as THREE from "./three-import.js";
import { createOverlayAnchor } from "./overlay-anchor.js";
import { makeCardTexture } from "./card-texture.js";

const DEG = Math.PI / 180;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smoothstep = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Round-cornered card face as a flat shape (6 segments per corner: smooth at close range). */
function roundedShape(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  const rr = Math.min(r, w / 2, h / 2);
  s.moveTo(x + rr, y);
  s.lineTo(x + w - rr, y);
  s.quadraticCurveTo(x + w, y, x + w, y + rr);
  s.lineTo(x + w, y + h - rr);
  s.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  s.lineTo(x + rr, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - rr);
  s.lineTo(x, y + rr);
  s.quadraticCurveTo(x, y, x + rr, y);
  return s;
}

/**
 * @param {object} o
 * @param {object} o.cfg    CONFIG.objects.evidence
 * @param {object} o.colors CONFIG.colors
 * @param {HTMLElement} o.host  element that holds the DOM overlays (position: fixed)
 * @param {Array<{index:string, meta:string, quote:string, alert?:boolean}>} o.cards
 */
export function createEvidenceCards(o) {
  const cfg = o.cfg;
  const cc = cfg.card;
  const cards = [];
  const group = new THREE.Group();
  group.name = "ugh3d-evidence";
  const rng = makeRng(20260311);

  const shape = roundedShape(cc.w, cc.h, cc.radius);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: cc.depth,
    bevelEnabled: true,
    bevelThickness: cc.depth * 0.42,
    bevelSize: cc.depth * 0.55,
    bevelSegments: 2,
    curveSegments: 8
  });
  geo.translate(0, 0, -cc.depth / 2); // centred on its own z
  geo.computeBoundingSphere();

  const pxPerUnit = 420; // face texture resolution

  (o.cards || []).forEach(function (data, i) {
    const flight = cfg.flights[i] || cfg.flights[cfg.flights.length - 1];

    // --- body: dark metal stock, picks up the key and the rim ------------------------
    // The stock is a hair lighter than the room so the bevel catches the key light as an edge.
    const bodyMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x22242c),
      metalness: 0.3,
      roughness: 0.5,
      emissive: new THREE.Color(0x14120e),
      emissiveIntensity: 0.3
    });
    const body = new THREE.Mesh(geo, bodyMat);
    body.name = "ugh3d-evidence-body-" + i;
    body.frustumCulled = false; // the pivot moves every frame; never let a stale sphere cull it

    // --- face: the printed card (texture) --------------------------------------------
    const tex = makeCardTexture({ cfg: cc, colors: o.colors, data: data, pxPerUnit: pxPerUnit });
    const faceMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0xffffff),
      map: tex || null,
      transparent: true,
      opacity: 1,
      metalness: 0.0,
      roughness: 0.82,
      envMapIntensity: 0,
      side: THREE.DoubleSide, // a card that turns past 90° must not vanish: it keeps its printed face
      depthWrite: true
    });
    const faceGeo = new THREE.PlaneGeometry(cc.w, cc.h);
    const face = new THREE.Mesh(faceGeo, faceMat);
    face.position.z = cc.depth / 2 + 0.003;
    face.frustumCulled = false;

    // --- hairline: a thin gold edge that catches the light ---------------------------
    const edge = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.PlaneGeometry(cc.w * 1.004, cc.h * 1.004)),
      new THREE.LineBasicMaterial({
        color: o.colors.goldSoft,
        transparent: true,
        opacity: cc.goldLine,
        depthWrite: false,
        fog: false
      })
    );
    edge.position.z = cc.depth / 2 + 0.004;
    edge.frustumCulled = false;

    const pivot = new THREE.Group();
    pivot.name = "ugh3d-evidence-card-" + i;
    pivot.add(body, face, edge);
    pivot.visible = false;
    group.add(pivot);

    // --- DOM overlay: the real Persian text, glued to the card -----------------------
    const overlay = document.createElement("div");
    overlay.className = "ugh3d-card-overlay" + (data.alert ? " ugh3d-card-overlay--alert" : "");
    overlay.setAttribute("aria-hidden", "true"); // the accessible copy is the page's own <li>
    overlay.dataset.card = String(i + 1);
    const elW = Math.round(cc.w * 130); // CSS px the overlay is authored at (scaled by the anchor)
    const elH = Math.round(cc.h * 130);
    overlay.style.width = elW + "px";
    overlay.style.height = elH + "px";
    overlay.innerHTML =
      '<span class="ugh3d-card-overlay__rule" aria-hidden="true"></span>' +
      '<span class="ugh3d-card-overlay__quote" dir="rtl" lang="fa"></span>' +
      '<span class="ugh3d-card-overlay__meta" dir="ltr"></span>';
    overlay.querySelector(".ugh3d-card-overlay__quote").textContent = data.quote;
    overlay.querySelector(".ugh3d-card-overlay__meta").textContent =
      (data.meta || "") + "  ·  " + (data.index || "");
    overlay.style.visibility = "hidden";
    if (o.host) o.host.appendChild(overlay);

    const anchor = createOverlayAnchor(pivot, overlay, { w: elW, h: elH, worldW: cc.w, worldH: cc.h, perspective: 1000 });

    cards.push({
      i: i,
      pivot: pivot,
      body: body,
      face: face,
      edge: edge,
      bodyMat: bodyMat,
      faceMat: faceMat,
      edgeMat: edge.material,
      overlay: overlay,
      anchor: anchor,
      flight: flight,
      // the third card owns the dissolve; the others just leave the frame
      dissolves: i === cfg.flights.length - 1,
      // state written by update(), read by the burst particles
      world: new THREE.Vector3(),
      right: new THREE.Vector3(),
      up: new THREE.Vector3(),
      normal: new THREE.Vector3(),
      scale: 1,
      alpha: 0,
      burst: 0
    });
  });

  /* ------------------------------------------------------------------
     Dissolve particles (one shared buffer for every card)
     ------------------------------------------------------------------ */
  const dcfg = cfg.dissolve;
  const maxP = dcfg.particles.desktop;
  const pos = new Float32Array(maxP * 3);
  const seed = new Float32Array(maxP * 4); // x,y (unit square), z (offset), w (size factor)
  const pAlpha = new Float32Array(maxP);
  for (let i = 0; i < maxP; i++) {
    seed[i * 4] = rng();
    seed[i * 4 + 1] = rng();
    seed[i * 4 + 2] = rng() * 2 - 1;
    seed[i * 4 + 3] = 0.55 + rng() * 0.9;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  pGeo.setAttribute("aAlpha", new THREE.BufferAttribute(pAlpha, 1));
  pGeo.setAttribute("aSize", new THREE.BufferAttribute(seed.subarray(0, maxP), 1));
  pGeo.setDrawRange(0, 0);
  const pMat = new THREE.ShaderMaterial({
    vertexShader: `
      attribute float aAlpha;
      attribute float aSize;
      uniform float uScale;
      varying float vAlpha;
      void main() {
        vAlpha = aAlpha;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(uScale * (0.018 * (0.4 + aSize)) / -mv.z, 1.0, 12.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      varying float vAlpha;
      void main() {
        vec2 d = gl_PointCoord - vec2(0.5);
        float r = dot(d, d);
        if (r > 0.25) discard;
        float soft = 1.0 - smoothstep(0.02, 0.25, r);
        gl_FragColor = vec4(uColor, vAlpha * soft);
        #include <colorspace_fragment>
      }
    `,
    uniforms: {
      uScale: { value: 600 },
      uColor: { value: new THREE.Color(o.colors.goldSoft) }
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const points = new THREE.Points(pGeo, pMat);
  points.name = "ugh3d-evidence-dissolve";
  points.frustumCulled = false;
  points.renderOrder = 3;
  group.add(points);

  let pCount = maxP;
  let reduced = false;
  let elapsed = 0;

  /* ------------------------------------------------------------------
     Key table sampling (config `keys`, by `f` inside a segment)
     ------------------------------------------------------------------ */
  const keys = cfg.keys;

  function sampleKeys(f) {
    let a = keys[0];
    let b = keys[keys.length - 1];
    for (let i = 0; i < keys.length - 1; i++) {
      if (f >= keys[i].f && f <= keys[i + 1].f) {
        a = keys[i];
        b = keys[i + 1];
        break;
      }
    }
    const span = b.f - a.f;
    let t = span > 1e-6 ? (f - a.f) / span : 0;
    t = t * t * (3 - 2 * t); // ease between keys
    const out = {
      phase: t < 0.5 ? a.phase : b.phase,
      alpha: a.alpha + (b.alpha - a.alpha) * t,
      focus: a.focus + (b.focus - a.focus) * t,
      glow: a.glow + (b.glow - a.glow) * t,
      burst: a.burst + (b.burst - a.burst) * t,
      env: a.env + (b.env - a.env) * t,
      dom: a.dom + (b.dom - a.dom) * t
    };
    // progress inside the whole segment, used for the dissolve
    out.f = f;
    return out;
  }

  /** 0..1 flight progress of a card at story value `ev` (0..3). */
  function localOf(i, ev) {
    // One card at a time: a flight owns a 1.0-wide window of `ev` (0..3) and hands over to the next.
    // Card i's window is [i, i+1]; it enters, passes the camera and leaves inside it.
    return clamp(ev - i, 0, 1);
  }

  /** Pose of a flight at progress f: enter -> pass -> exit. */
  function flightPose(fl, f, out) {
    const a = fl.enter;
    const b = fl.pass;
    const c = fl.exit;
    const mid = 0.6; // the pass is reached at 60% of the segment
    let t = f <= mid ? f / mid : (f - mid) / (1 - mid);
    t = clamp(t, 0, 1);
    const from = f <= mid ? a : b;
    const to = f <= mid ? b : c;
    // ease: slow entrance, quick sweep past the camera, gentle exit
    const e = f <= mid ? t * t * (3 - 2 * t) : 1 - Math.pow(1 - t, 2.2);
    out.x = from.x + (to.x - from.x) * e;
    out.y = from.y + (to.y - from.y) * e;
    out.z = from.z + (to.z - from.z) * e;
    out.scale = from.scale + (to.scale - from.scale) * e;
    out.tilt = from.tilt + (to.tilt - from.tilt) * e;
    out.roll = from.roll + (to.roll - from.roll) * e;
    return out;
  }

  const pose = { x: 0, y: 0, z: 0, scale: 1, tilt: 0, roll: 0 };

  /**
   * Place and light every card for this frame.
   * @param {object} frame   director.getFrame() — camera eye + basis
   * @param {number} ev      story channel evStep (0..3)
   * @param {number} dt      seconds
   * @returns {{env:number}} how visible the evidence environment should be
   */
  function update(frame, ev, dt) {
    dt = typeof dt === "number" && Number.isFinite(dt) ? dt : 0;
    ev = typeof ev === "number" && Number.isFinite(ev) ? ev : 0;
    elapsed += reduced ? 0 : dt;
    const fx = frame.fx, fy = frame.fy, fz = frame.fz;
    const rx = frame.rx, ry = frame.ry, rz = frame.rz;
    const ux = frame.ux, uy = frame.uy, uz = frame.uz;
    // x/y are measured off the camera AXIS, z off the look-at point (same space as the phone)
    const look = frame.eyeDistance || 0;

    let env = 0;

    for (let k = 0; k < cards.length; k++) {
      const card = cards[k];
      const f = localOf(k, ev);
      const s = sampleKeys(f);
      if (k === 0) env = s.env;

      const visible = ev > k - 0.999 && ev < k + 1 && s.alpha > 0.004;
      const dissolving = card.dissolves && f >= dcfg.start && f <= dcfg.end;
      const gone = card.dissolves ? f > dcfg.end : f >= 0.9995;
      card.pivot.visible = (visible || dissolving) && !gone && !(card.dissolves && f > dcfg.end);
      if (!card.pivot.visible) {
        card.anchor.hide();
        card.alpha = 0;
        card.burst = 0;
        continue;
      }

      flightPose(card.flight, f, pose);

      // a little life: the card drifts on its own axis (time based, tiny, off under reduced motion)
      const sway = reduced ? 0 : Math.sin(elapsed * 0.9 + k * 2.1) * 0.035;
      const bob = reduced ? 0 : Math.cos(elapsed * 0.7 + k * 1.3) * 0.022;

      card.pivot.position.set(
        frame.x + fx * look + rx * pose.x + ux * (pose.y + bob) + fx * pose.z,
        frame.y + fy * look + ry * pose.x + uy * (pose.y + bob) + fy * pose.z,
        frame.z + fz * look + rz * pose.x + uz * (pose.y + bob) + fz * pose.z
      );

      // face the camera (billboard), then tilt/roll: readable text at every distance.
      // lookAt aims an object's -Z at the target, so the eye goes on the far side and the card's
      // +Z face (the printed one) looks at the camera.
      card.pivot.quaternion.setFromRotationMatrix(
        tmpMat.lookAt(
          card.pivot.position,
          tmpEye.set(
            card.pivot.position.x * 2 - frame.x,
            card.pivot.position.y * 2 - frame.y,
            card.pivot.position.z * 2 - frame.z
          ),
          tmpUp.set(0, 1, 0)
        )
      );
      card.pivot.rotateY((pose.tilt + sway) * DEG);
      card.pivot.rotateZ((pose.roll + sway * 0.6) * DEG);
      card.pivot.scale.setScalar(pose.scale);

      // focus: a card deep in the room is softer and dimmer, one passing the camera is sharp
      const focus = Math.max(0.22, s.focus); // a card deep in the room is dimmer, never black
      const alpha = s.alpha * (dissolving ? 1 - smoothstep(dcfg.start, dcfg.end, f) : 1);
      card.alpha = alpha;
      card.burst = dissolving ? smoothstep(dcfg.start, dcfg.end, f) : 0;

      // the face is self-lit just enough to stay legible deep in the fog; the body stays dark
      // the printed face is unlit (MeshBasicMaterial): it keeps its ink and its contrast at any
      // distance, while the body around it still takes the key light
      card.faceMat.opacity = clamp(alpha, 0, 1);
      // the DOM text is the readable copy: it only fades where the card is genuinely far away
      card.domFactor = 0.55 + 0.45 * focus;
      card.bodyMat.emissiveIntensity = 0.2 + s.glow * 0.25;
      card.bodyMat.opacity = 1;
      card.edgeMat.opacity = clamp(cc.goldLine * (0.25 + 0.75 * focus) * alpha, 0, 1);

      // world vectors for the burst particles
      card.pivot.updateMatrixWorld();
      card.world.setFromMatrixPosition(card.pivot.matrixWorld);
      card.right.setFromMatrixColumn(card.pivot.matrixWorld, 0).normalize();
      card.up.setFromMatrixColumn(card.pivot.matrixWorld, 1).normalize();
      card.normal.setFromMatrixColumn(card.pivot.matrixWorld, 2).normalize();
      card.scale = pose.scale;

      // the DOM text follows the card, and fades where the card is too far or too oblique to read
      const domOpacity = s.dom * card.domFactor * alpha;
      card.anchor.update(o.camera, o.width(), o.height(), domOpacity);
    }

    /* ---- burst particles: the dissolving card breaks into gold dust ---------- */
    const dissolver = cards[cards.length - 1];
    let n = 0;
    if (dissolver && dissolver.burst > 0 && !reduced) {
      const b = dissolver.burst;
      n = Math.round(pCount * clamp(b * 1.15, 0, 1));
      for (let i = 0; i < n; i++) {
        const sx = (seed[i * 4] - 0.5) * cc.w * dissolver.scale;
        const sy = (seed[i * 4 + 1] - 0.5) * cc.h * dissolver.scale;
        const sz = seed[i * 4 + 2] * dcfg.spread * 0.6;
        // drift outward from the card's centre as it comes apart
        const drift = dcfg.drift * (0.35 + seed[i * 4 + 3]) * b;
        const wob = Math.sin(elapsed * 1.6 + i * 0.7) * drift * 0.35;
        pos[i * 3] =
          dissolver.world.x + dissolver.right.x * (sx + sx * drift + wob) +
          dissolver.up.x * (sy + sy * drift) + dissolver.normal.x * (sz + drift * 2);
        pos[i * 3 + 1] =
          dissolver.world.y + dissolver.right.y * (sx + sx * drift + wob) +
          dissolver.up.y * (sy + sy * drift) + dissolver.normal.y * (sz + drift * 2);
        pos[i * 3 + 2] =
          dissolver.world.z + dissolver.right.z * (sx + sx * drift + wob) +
          dissolver.up.z * (sy + sy * drift) + dissolver.normal.z * (sz + drift * 2);
        // particles appear progressively, then dim as the card is fully gone
        const appear = clamp((b - seed[i * 4] * 0.55) * 3.2, 0, 1);
        pAlpha[i] = appear * (1 - smoothstep(0.72, 1, b)) * (0.45 + 0.55 * seed[i * 4 + 1]);
      }
      pGeo.attributes.position.needsUpdate = true;
      pGeo.attributes.aAlpha.needsUpdate = true;
      pGeo.setDrawRange(0, n);
    } else if (pGeo.drawRange.count !== 0) {
      pGeo.setDrawRange(0, 0);
    }
    points.visible = n > 0;

    return { env: env };
  }

  /* ------------------------------------------------------------------ */
  const tmpMat = new THREE.Matrix4();
  const tmpEye = new THREE.Vector3();
  const tmpUp = new THREE.Vector3(0, 1, 0);

  function setViewport(v) {
    pCount = v.mobile ? dcfg.particles.mobile : dcfg.particles.desktop;
    // point size: keep the dust the same physical size whatever the fov / buffer height
    pMat.uniforms.uScale.value = v.bufferHeight / (2 * Math.tan((v.fov * Math.PI) / 360));
    for (let i = 0; i < cards.length; i++) {
      // the overlay is authored in CSS px; nothing to rescale, the anchor does the fit
      cards[i].overlay.dataset.viewport = v.mobile ? "mobile" : "desktop";
    }
  }

  function setReduced(flag) {
    reduced = !!flag;
  }

  /** Hide everything (fallback / dispose). DOM overlays are removed by the caller. */
  function hideAll() {
    for (let i = 0; i < cards.length; i++) {
      cards[i].pivot.visible = false;
      cards[i].anchor.hide();
    }
    points.visible = false;
    pGeo.setDrawRange(0, 0);
  }

  function getState() {
    return cards.map(function (c) {
      return {
        index: c.i + 1,
        visible: c.pivot.visible,
        alpha: Math.round(c.alpha * 100) / 100,
        burst: Math.round(c.burst * 100) / 100,
        position: c.pivot.position.toArray().map(function (n) { return Math.round(n * 100) / 100; }),
        overlay: c.overlay.style.visibility,
        domOpacity: c.overlay.style.opacity || "1"
      };
    });
  }

  return {
    group,
    cards,
    points,
    update,
    setViewport,
    setReduced,
    hideAll,
    getState,
    overlays: cards.map(function (c) { return c.overlay; })
  };
}

/** Small deterministic RNG so the dust layout is identical on every load. */
function makeRng(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
