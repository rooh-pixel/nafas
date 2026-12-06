// TEST DOUBLE — NOT Three.js (Phase 02B variant of tests/phase02/mock_three.js).
// Records what the app hands to the renderer so the scroll-driven camera, fov/roll, light, fog and
// environment-opacity values can be measured in a real browser. It proves nothing about what is
// actually drawn, GLSL, or GPU performance.
const L = (window.__mock = { frames: [], sceneRef: null, render: 0, setSize: [], pixelRatio: [], drawRange: [], disposed: 0, forceLoss: 0, calls: {}, lights: [], fog: null, record: false, lastCam: null, objects: 0 });
const hit = (k) => (L.calls[k] = (L.calls[k] || 0) + 1);
const v3 = () => ({ x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } });
class ColorM { constructor(c) { this.c = c === undefined ? 0xffffff : c; this.mix = 0; } copy(o) { this.c = o.c; this.mix = 0; return this; } lerp(o, t) { this.mix = t; this.c2 = o.c; return this; } set(c) { this.c = c; return this; } }
export const REVISION = "mock";
export const SRGBColorSpace = "srgb";
export const DoubleSide = 2;
export const Color = ColorM;
export class Group { constructor() { this.children = []; this.position = v3(); this.scale = v3(); this.rotation = { y: 0 }; } add(...c) { this.children.push(...c); } }
class Light { constructor(c, i) { this.position = v3(); this.color = new ColorM(c); this.intensity = i; L.lights.push(this); } }
export class HemisphereLight extends Light { constructor(a, b, i) { super(a, i); this.kind = "hemi"; } }
export class DirectionalLight extends Light { constructor(c, i) { super(c, i); this.kind = "dir"; } }
export class PlaneGeometry { constructor() { hit("PlaneGeometry"); } dispose() {} }
export class EdgesGeometry { dispose() {} }
class Mat { constructor(o) { Object.assign(this, o); if (this.color !== undefined && !(this.color instanceof ColorM)) this.color = new ColorM(this.color); L.objects++; } dispose() { L.disposed++; } }
export class MeshBasicMaterial extends Mat {}
export class MeshStandardMaterial extends Mat {}
export class LineBasicMaterial extends Mat {}
export class CanvasTexture { constructor(c) { this.canvas = c; } dispose() {} }
export class Mesh { constructor(g, m) { this.geometry = g; this.material = m; this.position = v3(); this.rotation = { y: 0 }; this.scale = v3(); this.children = []; } add(c) { this.children.push(c); } }
export class LineSegments extends Mesh {}
export class BufferAttribute { constructor(a, n) { this.array = a; this.n = n; } }
export class BufferGeometry { setAttribute(k, v) { (this.attrs ||= {})[k] = v; } setDrawRange(a, b) { L.drawRange.push(b); } dispose() {} }
export class ShaderMaterial extends Mat { constructor(o) { super(o); } }
export class Points extends Mesh {}
export class FogExp2 { constructor(c, d) { this.density = d; L.fog = this; } }
export class Scene { constructor() { this.kids = []; L.sceneRef = this; } add(...c) { this.kids.push(...c); } traverse(f) { const walk = (o) => { f(o); (o.children || []).forEach(walk); }; walk(this); this.kids.forEach(walk); } clear() { this.kids = []; } }
export class PerspectiveCamera {
  constructor(fov, a) { this.fov = fov; this.aspect = a; this.position = v3(); this.up = v3(); this.up.y = 1; this.look = [0, 0, 0]; }
  lookAt(x, y, z) { hit("lookAt"); this.look = [x, y, z]; }
  updateProjectionMatrix() { hit("updateProjectionMatrix"); }
}
export class WebGLRenderer {
  constructor(o) { this.opts = o; this.pr = 1; this.info = { render: { calls: 3 } }; L.opts = o; }
  getContext() { return {}; }
  setClearColor() {}
  setPixelRatio(p) { this.pr = p; L.pixelRatio.push(p); }
  getPixelRatio() { return this.pr; }
  setSize(w, h, s) { L.setSize.push([w, h, s]); }
  render(scene, cam) {
    L.render++;
    if (cam) L.lastCam = { p: [cam.position.x, cam.position.y, cam.position.z], t: cam.look.slice(), fov: cam.fov, up: [cam.up.x, cam.up.y] };
    if (L.record && cam) L.frames.push([performance.now(), cam.position.x, cam.position.y, cam.position.z, cam.look[0], cam.look[1], cam.look[2], cam.fov, cam.up.x]);
  }
  dispose() { L.disposed++; }
  forceContextLoss() { L.forceLoss++; }
}
