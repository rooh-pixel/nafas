// TEST DOUBLE — NOT Three.js (Phase 02 variant of tests/phase01/mock_three.js).
// Additionally records the camera pose handed to render() so camera choreography can be
// measured in a real browser. Proves nothing about actual WebGL output or what is drawn.
const L = (window.__mock = { frames: [], sceneRef: null, render: 0, setSize: [], pixelRatio: [], drawRange: [], disposed: 0, forceLoss: 0, calls: {} });
const hit = (k) => (L.calls[k] = (L.calls[k] || 0) + 1);
const v3 = () => ({ x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } });
export const REVISION = "mock";
export const SRGBColorSpace = "srgb";
export const DoubleSide = 2;
export class Color { constructor(c) { this.c = c; } }
export class Group { constructor() { this.children = []; } add(...c) { this.children.push(...c); } }
class Light { constructor() { this.position = v3(); } }
export class HemisphereLight extends Light {}
export class DirectionalLight extends Light {}
export class PlaneGeometry { constructor() { hit("PlaneGeometry"); } dispose() {} }
export class EdgesGeometry { dispose() {} }
class Mat { constructor(o) { Object.assign(this, o); } dispose() { L.disposed++; } }
export class MeshBasicMaterial extends Mat {}
export class MeshStandardMaterial extends Mat {}
export class LineBasicMaterial extends Mat {}
export class CanvasTexture { constructor(c) { this.canvas = c; } dispose() {} }
export class Mesh { constructor(g, m) { this.geometry = g; this.material = m; this.position = v3(); this.rotation = { y: 0 }; this.scale = v3(); this.children = []; } add(c) { this.children.push(c); } }
export class LineSegments extends Mesh {}
export class BufferAttribute { constructor(a, n) { this.array = a; this.n = n; } }
export class BufferGeometry { setAttribute(k, v) { (this.attrs ||= {})[k] = v; } setDrawRange(a, b) { L.drawRange.push(b); } dispose() {} }
export class ShaderMaterial extends Mat {}
export class Points extends Mesh {}
export class FogExp2 {}
export class Scene { constructor() { this.kids = []; L.sceneRef = this; } add(...c) { this.kids.push(...c); } traverse(f) { f(this); this.kids.forEach((k) => { f(k); (k.children || []).forEach(f); }); } clear() { this.kids = []; } }
export class PerspectiveCamera { constructor(fov, a) { this.fov = fov; this.aspect = a; this.position = v3(); this.look = [0, 0, 0]; } lookAt(x, y, z) { hit("lookAt"); this.look = [x, y, z]; } updateProjectionMatrix() {} }
export class WebGLRenderer {
  constructor(o) { this.opts = o; this.pr = 1; this.info = { render: { calls: 3 } }; L.opts = o; }
  getContext() { return {}; }
  setClearColor() {}
  setPixelRatio(p) { this.pr = p; L.pixelRatio.push(p); }
  getPixelRatio() { return this.pr; }
  setSize(w, h, s) { L.setSize.push([w, h, s]); }
  render(scene, cam) { L.render++; if (L.record && cam) L.frames.push([performance.now(), cam.position.x, cam.position.y, cam.position.z, cam.look[0], cam.look[1], cam.look[2]]); }
  dispose() { L.disposed++; }
  forceContextLoss() { L.forceLoss++; }
}
