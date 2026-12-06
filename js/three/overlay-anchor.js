/**
 * overlay-anchor.js — keeps DOM content glued to a 3D object (Phase 03).
 *
 * The evidence cards and the phone are real objects in the Three.js scene, but their text must stay
 * real, selectable, readable HTML (Persian shaping, RTL, screen readers, no canvas fonts). So each
 * object carries a small DOM element that is positioned, scaled and rotated every frame from the
 * object's projected corners — a 2D affine fit of the projected quad.
 *
 * Why a matrix and not just translate/scale: the projected card is a general quad (perspective), so
 * "translate + uniform scale" would drift by a few pixels as the card turns. A CSS `matrix(a,b,c,d,e,f)`
 * maps the element's own rectangle onto the average of the quad's edges — a true 2D homography
 * approximation — which is exact for a front-facing card and still tight for a turned one.
 *
 * Everything here is read-only with respect to the page: no listener, no layout read (only the
 * element's own offsetWidth/Height, which the browser keeps cached).
 */
import * as THREE from "./three-import.js";

/**
 * @param {THREE.Object3D} object the object to follow (its own matrixWorld must be current)
 * @param {HTMLElement} el      the DOM element to place
 * @param {{w:number,h:number,perspective:number}} cfg  w/h = element size in CSS px, perspective = px
 */
export function createOverlayAnchor(object, el, cfg) {
  const v = new THREE.Vector3();
  // Most anchors (the phone glass) are already scaled to a 1x1 plane. Evidence
  // cards anchor to an unscaled pivot, so they pass their actual world dimensions.
  const halfW = (cfg.worldW || 1) * 0.5;
  const halfH = (cfg.worldH || 1) * 0.5;
  const corners = [
    new THREE.Vector3(-halfW, halfH, 0), // top-left
    new THREE.Vector3(halfW, halfH, 0), // top-right
    new THREE.Vector3(-halfW, -halfH, 0), // bottom-left
    new THREE.Vector3(halfW, -halfH, 0) // bottom-right
  ];
  const p = [null, null, null, null];
  for (let i = 0; i < 4; i++) p[i] = { x: 0, y: 0 };
  let shown = -1; // -1 unknown, 0 hidden, 1 shown
  let last = "";

  /**
   * @param {THREE.Camera} camera
   * @param {number} width  canvas CSS width
   * @param {number} height canvas CSS height
   * @param {number} opacity 0..1 (0 hides the element completely)
   * @returns {boolean} true when the element is on screen
   */
  function update(camera, width, height, opacity) {
    const op = opacity === undefined ? 1 : opacity;
    if (op <= 0.002) {
      if (shown !== 0) {
        el.style.visibility = "hidden";
        shown = 0;
      }
      return false;
    }

    object.updateMatrixWorld();
    let anyBehind = false;
    for (let i = 0; i < 4; i++) {
      v.copy(corners[i]);
      v.applyMatrix4(object.matrixWorld);
      v.project(camera); // NDC
      if (v.z > 1 || v.z < -1) anyBehind = true;
      p[i].x = (v.x * 0.5 + 0.5) * width;
      p[i].y = (-v.y * 0.5 + 0.5) * height;
    }

    // Signed area of the projected quad: <= 0 means the face has turned away from the camera.
    const area =
      (p[1].x - p[0].x) * (p[3].y - p[0].y) - (p[3].x - p[0].x) * (p[1].y - p[0].y);
    const visible = !anyBehind && Math.abs(area) > 0.5;
    if (!visible) {
      if (shown !== 0) {
        el.style.visibility = "hidden";
        shown = 0;
      }
      return false;
    }

    const w = cfg.w;
    const h = cfg.h;
    // edge vectors of the projected quad, in the element's own axes
    const ax = (p[1].x - p[0].x) / w; // right
    const ay = (p[1].y - p[0].y) / w;
    const cx = (p[2].x - p[0].x) / h; // down
    const cy = (p[2].y - p[0].y) / h;

    const tf =
      "matrix(" +
      r4(ax) + "," + r4(ay) + "," + r4(cx) + "," + r4(cy) + "," +
      r2(p[0].x) + "," + r2(p[0].y) + ")";

    if (tf !== last) {
      el.style.transform = tf;
      last = tf;
    }
    if (Math.abs(op - 1) > 0.01) el.style.opacity = String(r2(op));
    else if (el.style.opacity) el.style.opacity = "";
    if (shown !== 1) {
      el.style.visibility = "visible";
      shown = 1;
    }
    return true;
  }

  function hide() {
    if (shown !== 0) {
      el.style.visibility = "hidden";
      shown = 0;
    }
  }

  return { update, hide, el, cfg };
}

const r2 = (n) => Math.round(n * 100) / 100;
const r4 = (n) => Math.round(n * 10000) / 10000;
