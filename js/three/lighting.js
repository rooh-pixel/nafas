/**
 * lighting.js — restrained cinematic rig: soft hemisphere base, warm key,
 * cool-ivory rim. No shadows, no per-frame work.
 */
import * as THREE from "./three-import.js";

export function createLighting(cfg) {
  const group = new THREE.Group();
  group.name = "ugh3d-lighting";

  const hemi = new THREE.HemisphereLight(cfg.hemisphere.sky, cfg.hemisphere.ground, cfg.hemisphere.intensity);

  const key = new THREE.DirectionalLight(cfg.key.color, cfg.key.intensity);
  key.position.set(cfg.key.position.x, cfg.key.position.y, cfg.key.position.z);

  const rim = new THREE.DirectionalLight(cfg.rim.color, cfg.rim.intensity);
  rim.position.set(cfg.rim.position.x, cfg.rim.position.y, cfg.rim.position.z);

  group.add(hemi, key, rim);
  return { group, lights: { hemi, key, rim } };
}
