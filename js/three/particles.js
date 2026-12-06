/**
 * particles.js — sparse golden dust as ONE THREE.Points object.
 *
 * Drift runs entirely on the GPU (uTime in the vertex shader), so the CPU
 * cost per frame is a single uniform write. Per-particle size needs a tiny
 * custom shader because PointsMaterial has no per-point size attribute.
 */
import * as THREE from "./three-import.js";

// mulberry32: small deterministic PRNG so the layout is the same every load.
function makeRng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uMotion;
  uniform float uAmp;
  uniform float uScale;
  uniform float uXScale;
  uniform float uMaxPx;
  attribute float aSize;
  attribute float aPhase;
  attribute float aSpeed;
  attribute float aAlpha;
  varying float vAlpha;
  void main() {
    vec3 p = position;
    p.x *= uXScale;
    float t = uTime * aSpeed + aPhase;
    p += vec3(sin(t * 0.9), cos(t * 0.7) * 0.8, sin(t * 0.5)) * uAmp * uMotion;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(aSize * uScale / -mv.z, 1.0, uMaxPx);
    vAlpha = aAlpha;
  }
`;

const FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float soft = 1.0 - smoothstep(0.0, 0.5, d);
    soft *= soft;
    gl_FragColor = vec4(uColor, soft * vAlpha * uOpacity);
    #include <colorspace_fragment>
  }
`;

export function createParticles(cfg, colors) {
  const max = cfg.count.desktop;
  const rng = makeRng(cfg.seed);
  const v = cfg.volume;

  const position = new Float32Array(max * 3);
  const size = new Float32Array(max);
  const phase = new Float32Array(max);
  const speed = new Float32Array(max);
  const alpha = new Float32Array(max);

  for (let i = 0; i < max; i++) {
    const z = v.zFar + rng() * (v.zNear - v.zFar);
    position[i * 3] = (rng() * 2 - 1) * v.x;
    position[i * 3 + 1] = (rng() * 2 - 1) * v.y;
    position[i * 3 + 2] = z;

    size[i] = cfg.size.min + rng() * (cfg.size.max - cfg.size.min);
    phase[i] = rng() * Math.PI * 2;
    speed[i] = cfg.drift.speedMin + rng() * (cfg.drift.speedMax - cfg.drift.speedMin);

    // Distant particles are dimmer: reads as atmospheric depth.
    const depth01 = (z - v.zFar) / (v.zNear - v.zFar); // 0 far .. 1 near
    const fade = cfg.depthFade + (1 - cfg.depthFade) * depth01;
    alpha[i] = (cfg.alpha.min + rng() * (cfg.alpha.max - cfg.alpha.min)) * fade;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geometry.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
  geometry.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1));
  geometry.setAttribute("aSpeed", new THREE.BufferAttribute(speed, 1));
  geometry.setAttribute("aAlpha", new THREE.BufferAttribute(alpha, 1));
  geometry.setDrawRange(0, cfg.count.desktop);

  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      uTime: { value: 0 },
      uMotion: { value: 1 },
      uAmp: { value: cfg.drift.amplitude },
      uScale: { value: 1 },
      uXScale: { value: 1 },
      uMaxPx: { value: cfg.maxPointPx },
      uColor: { value: new THREE.Color(colors.goldSoft) },
      uOpacity: { value: cfg.opacity }
    },
    transparent: true,
    depthWrite: false
  });

  const points = new THREE.Points(geometry, material);
  points.name = "ugh3d-particles";
  points.frustumCulled = false; // positions are displaced in the shader

  let count = cfg.count.desktop;

  return {
    points,
    getCount: () => count,

    /** Advance drift. `seconds` is accumulated animation time. */
    update(seconds) {
      material.uniforms.uTime.value = seconds;
    },

    /** 1 = normal drift, 0 = frozen (reduced motion). */
    setMotion(scale) {
      material.uniforms.uMotion.value = scale;
    },

    /**
     * @param {{bufferHeight:number, fov:number, aspect:number, mobile:boolean}} view
     */
    setViewport(view) {
      material.uniforms.uScale.value = view.bufferHeight / (2 * Math.tan((view.fov * Math.PI) / 360));
      material.uniforms.uXScale.value = Math.min(1, Math.max(cfg.minXScale, view.aspect / (16 / 9)));
      count = view.mobile ? cfg.count.mobile : cfg.count.desktop;
      geometry.setDrawRange(0, count);
    }
  };
}
