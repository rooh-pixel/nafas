/**
 * three-import.js — the ONLY place the Three.js source is named.
 *
 * Pinned to an exact version (never @latest). Every other 3D module imports
 * `* as THREE` from this file, so switching to a vendored copy later is a
 * one-line change here, e.g.:
 *
 *   export * from "../vendor/three.module.js";
 *
 * Note: ES-module imports cannot carry an SRI hash. The exact-version URL is
 * the integrity guard; vendoring locally is the stronger option for release.
 */
export * from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";
