/**
 * phone-object.js — Phase 03, part 3: the Instagram phone as a real 3D device.
 *
 * A bevelled body, a metal frame, a black glass screen and a camera island, lit by the same rig as the
 * rest of the scene. The screenshot itself is NOT a texture: the page's own `<a class="phone">` (with the
 * real profile image and the real Instagram link) is placed on the projected screen every frame by
 * overlay-anchor.js, so the link stays a real link, the image stays a real image, and the whole thing
 * reads as a device because the body around it has real depth, bevel and light.
 *
 * Interaction (pointer events: mouse, pen and touch through one path):
 *   - drag anywhere on the phone turns it (clamped to CONFIG.objects.phone.limit)
 *   - release keeps the speed and settles with inertia back inside the limits
 *   - a drag never fires the link: a click is suppressed when the pointer moved more than 6 px
 *   - the screen is a real link for the keyboard: Enter/Space still open the profile
 *   - optional device orientation: off by default, needs a permission tap on iOS
 *
 * Story: the story channel `phone` (0..1) brings the device in on the success scene. Scroll scrubs it;
 * the drag is the visitor's own layer on top and is never written back into the story.
 */
import * as THREE from "./three-import.js";
import { createOverlayAnchor } from "./overlay-anchor.js";

const DEG = Math.PI / 180;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smoothstep = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

function roundedRectShape(w, h, r) {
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
 * @param {object} o.cfg      CONFIG.objects.phone
 * @param {object} o.colors   CONFIG.colors
 * @param {HTMLElement} o.element   the page's .phone link (its screen becomes the device's screen)
 * @param {HTMLElement} o.host      container for the screen overlay
 * @param {Function} o.onActivate   called on a real tap/Enter (the caller follows the link)
 */
export function createPhoneObject(o) {
  const cfg = o.cfg;
  const group = new THREE.Group();
  group.name = "ugh3d-phone";

  const shape = roundedRectShape(cfg.w, cfg.h, cfg.radius);
  const bodyGeo = new THREE.ExtrudeGeometry(shape, {
    depth: cfg.d,
    bevelEnabled: true,
    bevelThickness: cfg.d * 0.5,
    bevelSize: cfg.d * 0.5,
    bevelSegments: 3,
    curveSegments: 12
  });
  bodyGeo.translate(0, 0, -cfg.d / 2);

  // frame: a slightly larger rounded plate in brushed gold-tinted metal
  const frameGeo = new THREE.ExtrudeGeometry(roundedRectShape(cfg.w + 0.018, cfg.h + 0.018, cfg.radius + 0.009), {
    depth: cfg.d * 0.62,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
    curveSegments: 12
  });
  frameGeo.translate(0, 0, -cfg.d * 0.31);

  const frameMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x8d8272),
    metalness: 0.92,
    roughness: 0.28,
    emissive: new THREE.Color(o.colors.gold),
    emissiveIntensity: 0.06
  });
  const frame = new THREE.Mesh(frameGeo, frameMat);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x0d0e12),
    metalness: 0.55,
    roughness: 0.42
  });
  const body = new THREE.Mesh(bodyGeo, bodyMat);

  // glass: the screen plane the DOM is fitted onto
  const glassGeo = new THREE.PlaneGeometry(1, 1);
  const glassMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x05060a),
    metalness: 0.2,
    roughness: 0.18,
    emissive: new THREE.Color(0x000000),
    emissiveIntensity: 0
  });
  const glass = new THREE.Mesh(glassGeo, glassMat);
  glass.name = "ugh3d-phone-glass";

  const pivot = new THREE.Group();
  pivot.name = "ugh3d-phone-pivot";
  pivot.add(frame, body, glass);
  group.add(pivot);

  // side buttons: two tiny plates, only read as silhouettes against the light
  const btnGeo = new THREE.BoxGeometry(0.012, cfg.h * 0.09, cfg.d * 0.5);
  const btnMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(0x6d6459), metalness: 0.9, roughness: 0.3 });
  const volUp = new THREE.Mesh(btnGeo, btnMat);
  volUp.position.set(-cfg.w / 2 - 0.004, cfg.h * 0.24, 0);
  const volDown = new THREE.Mesh(btnGeo, btnMat);
  volDown.position.set(-cfg.w / 2 - 0.004, cfg.h * 0.13, 0);
  const power = new THREE.Mesh(new THREE.BoxGeometry(0.012, cfg.h * 0.12, cfg.d * 0.5), btnMat);
  power.position.set(cfg.w / 2 + 0.004, cfg.h * 0.16, 0);
  pivot.add(volUp, volDown, power);

  /* ------------------------------------------------------------------
     DOM screen: the real link + image, fitted to the glass
     ------------------------------------------------------------------ */
  const el = o.element;
  let overlay = null;
  let anchor = null;
  let screenW = 220;
  let screenH = 476;
  if (el && o.host) {
    overlay = document.createElement("div");
    overlay.className = "ugh3d-phone-screen";
    overlay.setAttribute("data-ugh3d-phone-screen", "");
    o.host.appendChild(overlay);
    anchor = createOverlayAnchor(glass, overlay, { w: screenW, h: screenH, perspective: 1000 });
    // The page's phone becomes the contents of the overlay (its own CSS frame is switched off by
    // `.ugh3d-phone-on .phone`). It keeps every attribute: href, target, rel, aria-label, the image.
    overlay.appendChild(el);
  }

  function layoutScreen(cssW, cssH) {
    // the glass is 1 x 1 world units; the DOM screen keeps the device's own aspect ratio
    const aspect = cfg.w / cfg.h;
    let w = Math.min(cfg.screen.maxW, Math.max(cfg.screen.minW, cssW * 0.4));
    let h = w / aspect;
    if (h > cfg.screen.maxH) {
      h = cfg.screen.maxH;
      w = h * aspect;
    }
    screenW = Math.round(w);
    screenH = Math.round(h);
    if (overlay) {
      overlay.style.width = screenW + "px";
      overlay.style.height = screenH + "px";
    }
    // the glass mesh keeps the screen's proportions inside the bezel
    const gw = cfg.w - cfg.bezel * 2;
    const gh = cfg.h - cfg.bezel * 2;
    glass.scale.set(gw, gh, 1);
    glass.position.z = cfg.d / 2 + 0.001;
    if (anchor) {
      anchor.cfg.w = screenW;
      anchor.cfg.h = screenH;
    }
    // the phone element itself fills the overlay
    if (el) {
      el.style.width = "100%";
      el.style.height = "100%";
    }
  }

  /* ------------------------------------------------------------------
     Story state + interaction
     ------------------------------------------------------------------ */
  const st = {
    enter: 0,
    target: 0,
    // visitor drag (degrees)
    dragX: 0,
    dragY: 0,
    velX: 0,
    velY: 0,
    dragging: false,
    pointerId: -1,
    lastX: 0,
    lastY: 0,
    lastT: 0,
    moved: 0,
    hover: 0,
    hoverTarget: 0,
    elapsed: 0,
    reduced: false,
    active: false
  };

  let lastScreenRect = { x: 0, y: 0, w: 0, h: 0 };

  /**
   * @param {object} camFrame director.getFrame()
   * @param {number} phone    story channel phone (0..1)
   * @param {number} dt       seconds
   * @param {number} width    canvas CSS width
   * @param {number} height   canvas CSS height
   */
  function update(camFrame, phone, dt, width, height) {
    dt = typeof dt === "number" && Number.isFinite(dt) ? dt : 0;
    st.elapsed += st.reduced ? 0 : dt;

    // Entrance is time based on purpose: it is an accent of the success scene, not part of the path.
    // The scroll channel only says whether the device is wanted yet (`enter.start`), so scrolling back
    // up never teleports it and the visitor's own drag survives every frame.
    const e = cfg.enter;
    const pk = typeof phone === "number" && Number.isFinite(phone) ? phone : 0;
    st.target = pk >= e.start ? 1 : 0;
    const step = st.reduced ? 1 : dt / cfg.enterDuration;
    st.enter = st.enter < st.target ? Math.min(st.target, st.enter + step) : Math.max(st.target, st.enter - step);

    // inertia + clamp when not dragging
    // A drag keeps the pose the visitor left it in; a hard flick is caught by the limits. Inertia
    // only carries the last movement a little further, it never snaps the device back.
    if (!st.dragging) {
      if (Math.abs(st.velX) > 0.01 || Math.abs(st.velY) > 0.01) {
        st.dragX += st.velX * dt;
        st.dragY += st.velY * dt;
        const damp = Math.exp(-cfg.inertia.decay * dt);
        st.velX *= damp;
        st.velY *= damp;
      }
      st.dragX = clamp(st.dragX, -cfg.limit.rx, cfg.limit.rx);
      st.dragY = clamp(st.dragY, -cfg.limit.ry, cfg.limit.ry);
    }

    const k = st.enter;
    st.active = k > 0.004;
    pivot.visible = st.active;
    if (overlay) overlay.style.display = st.active ? "" : "none";
    if (!st.active) {
      if (anchor) anchor.hide();
      return;
    }

    st.hover += (st.hoverTarget - st.hover) * (st.reduced ? 1 : 1 - Math.exp(-6 * dt));

    // camera-relative resting pose, then the visitor's drag on top
    const rest = cfg.rest;
    const portrait = width < 760;
    // Keep the headline and Persian copy unobstructed: on desktop the phone occupies
    // the right-hand column; on portrait screens it sits below the copy.
    const restX = portrait ? 0 : rest.x;
    const restY = portrait ? -1.48 : rest.y;
    const rx = rest.rx + st.dragX;
    const ry = rest.ry + st.dragY + (st.reduced ? 0 : Math.sin(st.elapsed * 0.45) * 1.2) + st.hover * 2;
    const rz = rest.rz;
    const dist = rest.z - (1 - k) * 1.8; // starts a little deeper and comes forward into place
    const lift = restY + (1 - k) * (portrait ? -0.15 : -0.35);

    const f = camFrame;
    // x/y are off the camera AXIS (not off the eye): the eye sits at (f.x + f.fx*r, …), so a device at
    // rest.x = 0 stands on the camera's line of sight instead of on its own shoulder.
    const look = f.eyeDistance;
    const px = f.x + f.fx * look + f.rx * rest.x + f.ux * lift + f.fx * dist;
    const py = f.y + f.fy * look + f.ry * rest.x + f.uy * lift + f.fy * dist;
    const pz = f.z + f.fz * look + f.rz * rest.x + f.uz * lift + f.fz * dist;
    pivot.position.set(px, py, pz);

    // face the camera, then apply the drag. `lookAt` aims an object's -Z at the target, so the eye is
    // placed on the far side: the screen (its +Z face) then looks at the camera.
    pivot.quaternion.setFromRotationMatrix(
      tmpM.lookAt(tmpP.set(px, py, pz), tmpE.set(px + (px - f.x), py + (py - f.y), pz + (pz - f.z)), tmpU.set(0, 1, 0))
    );
    pivot.rotateY(ry * DEG);
    pivot.rotateX(rx * DEG);
    pivot.rotateZ(rz * DEG);
    pivot.scale.setScalar(0.86 + 0.14 * k);

    // the screen is only readable once the device is mostly in place
    const screenOpacity = smoothstep(0.35, 0.95, k);
    glassMat.emissiveIntensity = 0.12 * screenOpacity;
    if (anchor) {
      layoutScreen(width, height);
      anchor.update(o.camera, width, height, screenOpacity);
      // remember the screen's on-screen box for the pointer hit test
      lastScreenRect = readRect();
    }
    frameMat.emissiveIntensity = 0.06 + st.hover * 0.12;
  }

  /** Axis-aligned box of the screen on page, read from the overlay element. */
  function readRect() {
    if (!overlay || overlay.style.visibility === "hidden") return { x: 0, y: 0, w: 0, h: 0 };
    const r = overlay.getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  }

  /* ------------------------------------------------------------------
     Pointer interaction — attached to the page's phone element
     ------------------------------------------------------------------ */
  const bound = [];
  function on(target, type, fn, opts) {
    target.addEventListener(type, fn, opts);
    bound.push([target, type, fn, opts]);
  }

  function down(ev) {
    if (!st.active) return;
    if (ev.button !== undefined && ev.button !== 0 && ev.pointerType === "mouse") return;
    st.dragging = true;
    st.pointerId = ev.pointerId;
    st.lastX = ev.clientX;
    st.lastY = ev.clientY;
    st.lastT = performance.now();
    st.velX = 0;
    st.velY = 0;
    st.moved = 0;
    try { target().setPointerCapture(ev.pointerId); } catch (e) { /* not fatal */ }
    if (o.onDragState) o.onDragState(true);
  }

  function move(ev) {
    if (!st.dragging || ev.pointerId !== st.pointerId) return;
    const now = performance.now();
    const dx = ev.clientX - st.lastX;
    const dy = ev.clientY - st.lastY;
    const dt = Math.max(1, now - st.lastT) / 1000;
    st.moved += Math.abs(dx) + Math.abs(dy);
    if (st.moved > 3) ev.preventDefault();
    // dragging right turns the device's left side toward the viewer
    const gain = cfg.dragGain;
    st.dragY = clamp(st.dragY + dx * gain, -cfg.limit.ry, cfg.limit.ry);
    st.dragX = clamp(st.dragX + dy * gain * 0.55, -cfg.limit.rx, cfg.limit.rx);
    st.velY = clamp(dx * gain / dt, -cfg.inertia.max, cfg.inertia.max);
    st.velX = clamp(dy * gain * 0.55 / dt, -cfg.inertia.max, cfg.inertia.max);
    st.lastX = ev.clientX;
    st.lastY = ev.clientY;
    st.lastT = now;
  }

  function up(ev) {
    if (ev.pointerId !== st.pointerId) return;
    st.dragging = false;
    st.pointerId = -1;
    if (o.onDragState) o.onDragState(false);
    // a drag must not navigate: swallow the click that follows a real drag
    if (st.moved > 6) {
      const swallow = function (e) {
        e.preventDefault();
        e.stopPropagation();
      };
      el.addEventListener("click", swallow, { capture: true, once: true });
      setTimeout(function () { el.removeEventListener("click", swallow, { capture: true }); }, 400);
    }
  }

  function target() {
    return el || overlay;
  }

  if (el) {
    on(el, "pointerdown", down);
    on(el, "pointermove", move);
    on(el, "pointerup", up);
    on(el, "pointercancel", up);
    on(el, "lostpointercapture", up);
    on(el, "pointerenter", function () { st.hoverTarget = 1; });
    on(el, "pointerleave", function () { st.hoverTarget = 0; });
    on(el, "dragstart", function (e) { e.preventDefault(); });
    // keyboard: the link itself stays the control
    on(el, "keydown", function (e) {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
      if (st.reduced) return;
      e.preventDefault();
      const step = 6;
      if (e.key === "ArrowLeft") st.dragY -= step;
      if (e.key === "ArrowRight") st.dragY += step;
      if (e.key === "ArrowUp") st.dragX -= step;
      if (e.key === "ArrowDown") st.dragX += step;
      st.dragY = clamp(st.dragY, -cfg.limit.ry, cfg.limit.ry);
      st.dragX = clamp(st.dragX, -cfg.limit.rx, cfg.limit.rx);
    });
  }

  /* ------------------------------------------------------------------
     Optional device orientation (off by default)
     ------------------------------------------------------------------ */
  let orientHandler = null;
  function enableDeviceMotion() {
    if (!window.DeviceOrientationEvent || orientHandler) return Promise.resolve(false);
    const attach = function () {
      orientHandler = function (e) {
        if (e.gamma === null || e.beta === null) return;
        st.dragY = clamp(-e.gamma * 0.5, -cfg.limit.ry, cfg.limit.ry);
        st.dragX = clamp((e.beta - 45) * 0.35, -cfg.limit.rx, cfg.limit.rx);
      };
      window.addEventListener("deviceorientation", orientHandler);
      return true;
    };
    if (typeof window.DeviceOrientationEvent.requestPermission === "function") {
      return window.DeviceOrientationEvent.requestPermission()
        .then(function (res) { return res === "granted" ? attach() : false; })
        .catch(function () { return false; });
    }
    return Promise.resolve(attach());
  }

  function disableDeviceMotion() {
    if (orientHandler) window.removeEventListener("deviceorientation", orientHandler);
    orientHandler = null;
  }

  function setReduced(flag) {
    st.reduced = !!flag;
  }

  function resetInteraction() {
    st.dragX = 0;
    st.dragY = 0;
    st.velX = 0;
    st.velY = 0;
    st.dragging = false;
    st.moved = 0;
  }

  function hide() {
    pivot.visible = false;
    if (overlay) overlay.style.display = "none";
    if (anchor) anchor.hide();
    st.active = false;
  }

  function destroy() {
    bound.forEach(function (b) { b[0].removeEventListener(b[1], b[2], b[3]); });
    bound.length = 0;
    disableDeviceMotion();
  }

  function getState() {
    return {
      visible: pivot.visible,
      enter: Math.round(st.enter * 100) / 100,
      target: Math.round(st.target * 100) / 100,
      dragX: Math.round(st.dragX * 10) / 10,
      dragY: Math.round(st.dragY * 10) / 10,
      dragging: st.dragging,
      velocity: Math.round(Math.hypot(st.velX, st.velY)),
      screenRect: {
        x: Math.round(lastScreenRect.x),
        y: Math.round(lastScreenRect.y),
        w: Math.round(lastScreenRect.w),
        h: Math.round(lastScreenRect.h)
      },
      overlay: overlay ? overlay.style.visibility : null
    };
  }

  const tmpM = new THREE.Matrix4();
  const tmpP = new THREE.Vector3();
  const tmpE = new THREE.Vector3();
  const tmpU = new THREE.Vector3();

  return {
    group,
    pivot,
    glass,
    overlay,
    update,
    setReduced,
    resetInteraction,
    enableDeviceMotion,
    disableDeviceMotion,
    hide,
    destroy,
    getState
  };
}
