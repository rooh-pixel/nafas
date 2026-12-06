// Deterministic simulation of camera-director.js (no browser, no Three.js, no timers).
// Drives advance(dt) at a fixed frame rate and checks per-frame steps, settle time and repeatability.
// Run: node tests/phase02/director_sim.mjs
import { createCameraDirector } from "../../js/three/camera-director.js";
import { CONFIG } from "../../js/three/three-config.js";

let fails = 0;
const ok = (name, cond, detail = "") => { if (!cond) fails++; console.log((cond ? "PASS " : "FAIL ") + name + (detail ? " | " + detail : "")); };

function rig({ mobile = false, aspect = 16 / 9, fps = 60 } = {}) {
  const cam = { position: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } }, look: [0, 0, 0], lookAt(x, y, z) { this.look = [x, y, z]; } };
  let p = 0;
  const d = createCameraDirector(cam, CONFIG.camera, () => {}, { cinematography: CONFIG.cinematography, canAnimate: () => true, onPose: () => {} });
  d.init(); d.setViewport({ aspect, mobile }); d.setScrollSource(() => p);
  const dt = 1 / fps;
  const snap = () => [cam.position.x, cam.position.y, cam.position.z, cam.look[0], cam.look[1], cam.look[2]];
  return {
    d, cam, snap,
    scrollTo(v) { p = v; d.markScrollDirty(); },
    /** run for `sec` simulated seconds; returns {maxStep, maxSpeed, restAt} */
    run(sec) {
      let prev = snap(), maxStep = 0, restAt = null, t = 0;
      for (let i = 0; i < Math.round(sec * fps); i++) {
        d.advance(dt); t += dt;
        const c = snap();
        maxStep = Math.max(maxStep, ...c.map((v, k) => Math.abs(v - prev[k])));
        prev = c;
        if (!d.isMoving() && restAt === null) restAt = t;
        if (d.isMoving()) restAt = null;
      }
      return { maxStep, maxSpeed: maxStep / dt, restAt };
    }
  };
}

for (const fps of [60, 30, 10]) {
  const r = rig({ fps });
  r.d.play("intro", { fromStart: true });
  const a = r.run(4);
  ok(`intro @${fps}fps: rests within 3.1 s`, a.restAt !== null && a.restAt <= 3.1, `rest at ${a.restAt?.toFixed(2)} s`);
  r.d.play("evidence"); const b = r.run(3);
  ok(`evidence @${fps}fps: rests within 2.1 s`, b.restAt !== null && b.restAt <= 2.1, `rest at ${b.restAt?.toFixed(2)} s`);
  r.d.play("forgiveness"); const c = r.run(3);
  ok(`forgiveness @${fps}fps: rests within 1.9 s`, c.restAt !== null && c.restAt <= 1.9, `rest at ${c.restAt?.toFixed(2)} s`);
  // forgiven -> instagram while the page smooth-scrolls to the bottom (worst case for the scroll-follow term)
  r.d.play("success");
  let worst = 0;
  for (let i = 0; i <= 20; i++) { r.scrollTo(i / 20); const m = r.run(0.2); worst = Math.max(worst, m.maxSpeed); }
  r.d.play("instagram");
  const e = r.run(8); worst = Math.max(worst, e.maxSpeed);
  ok(`forgiven -> instagram + page scroll @${fps}fps: speed <= 6 u/s, steps <= ${(6 / fps).toFixed(2)}`, worst <= 6.0, `max speed ${worst.toFixed(2)} u/s, max step ${(worst / fps).toFixed(3)}`);
  ok(`instagram @${fps}fps: fully at rest afterwards`, e.restAt !== null && !r.d.isMoving(), `rest at ${e.restAt?.toFixed(2)} s`);
}

// Repeatability: the same scene sequence from a cold start lands on identical poses at every frame rate
const poses = {};
for (const fps of [60, 30, 10]) {
  const r = rig({ fps });
  r.d.play("intro", { fromStart: true }); r.run(4);
  r.d.play("evidence"); r.run(3); const ev = r.snap();
  r.d.play("forgiveness"); r.run(3); const fo = r.snap();
  r.d.play("success"); r.run(4); const su = r.snap();
  poses[fps] = { ev, fo, su };
}
const same = (A, B) => A.every((v, i) => Math.abs(v - B[i]) < 1e-6);
ok("repeatable: evidence/forgiveness/success rest poses identical at 60/30/10 fps", ["ev", "fo", "su"].every((k) => same(poses[60][k], poses[30][k]) && same(poses[60][k], poses[10][k])));

// Interrupted transitions: 7 presets in 0.6 s, no NaN, ends exactly on the last one
{
  const r = rig({ fps: 60 });
  r.d.play("intro", { instant: true });
  let finite = true;
  for (const n of ["evidence", "forgiveness", "success", "intro", "evidence", "instagram", "intro"]) { r.d.play(n); r.run(0.09); if (!r.snap().every(Number.isFinite)) finite = false; }
  const m = r.run(4);
  const home = rig({ fps: 60 }); home.d.play("intro", { instant: true });
  ok("7 interrupted transitions: finite, ends on the intro rest pose", finite && same(r.snap(), home.snap()));
}

// Mobile profile: smaller motion, shorter durations
{
  const r = rig({ mobile: true, aspect: 390 / 844 });
  r.d.play("intro", { fromStart: true }); const a = r.run(3);
  ok("mobile intro rests within 0.75 x 3.0 s (+ 2 frames)", a.restAt !== null && a.restAt <= 2.25 + 2 / 60, `rest at ${a.restAt?.toFixed(2)} s`);
  r.d.play("evidence"); r.run(3);
  const [x, y, z] = r.snap();
  ok("mobile evidence: lateral shift <= 0.9 units (orbit scaled for portrait)", Math.abs(x) <= 0.9, `x ${x.toFixed(2)}`);
}

// Scroll parallax is bounded by the config caps and decays to exactly zero
for (const [label, mobile, cap] of [["desktop", false, CONFIG.cinematography.scroll.max.desktop], ["mobile", true, CONFIG.cinematography.scroll.max.mobile]]) {
  const r = rig({ mobile }); r.d.play("evidence", { instant: true }); r.run(0.1);
  const y0 = r.snap()[1];
  let peak = 0;
  for (let i = 0; i <= 40; i++) { r.scrollTo(i / 40); r.run(0.05); peak = Math.max(peak, Math.abs(r.snap()[1] - y0)); }
  ok(`${label} scroll parallax peak <= cap ${cap}`, peak <= cap + 1e-9 && peak > 0.05, `peak ${peak.toFixed(3)}`);
  const rest = r.run(6);
  ok(`${label} scroll parallax decays to the preset pose`, rest.restAt !== null && Math.abs(r.snap()[1] - y0) < 1e-6, `rest at ${rest.restAt?.toFixed(2)} s after scroll stops`);
}

// Worst case for the scroll-follow term: the page jumps from top to bottom in one go, at the app's 100 ms dt cap
for (const fps of [60, 10]) {
  const r = rig({ fps }); r.d.play("success", { instant: true }); r.run(0.1);
  r.scrollTo(1);
  const m = r.run(1.5);
  ok(`scroll jump top->bottom @${fps}fps: speed <= 6 u/s (this is what bounds D18 in the browser run)`, m.maxSpeed <= 6.0, `max speed ${m.maxSpeed.toFixed(2)} u/s, max step ${m.maxStep.toFixed(3)}`);
}

// Reduced motion: settle() finishes a move at once and drops scroll offset
{
  const r = rig(); r.d.play("success"); r.run(0.3); r.scrollTo(0.5); r.run(0.1);
  r.d.settle();
  const t = rig(); t.d.play("success", { instant: true });
  ok("reduced motion: settle() lands exactly on the preset and clears scroll offset", same(r.snap(), t.snap()) && !r.d.isMoving());
}

// Manual camera control must clear an in-flight scroll offset. Otherwise the
// director is in manual mode (advance() returns early) while isMoving() can
// remain true forever because the old scroll offset is still non-zero.
{
  const r = rig();
  r.d.play("intro", { instant: true });
  r.run(0.1);
  r.scrollTo(0.8);
  r.run(0.25);
  const hadScrollMotion = r.d.isMoving();
  r.d.setPosition(1, 2, 7);
  const state = r.d.getState();
  const manualStable = !r.d.isMoving() && state.preset === null && state.position.x === 1 && state.position.y === 2 && state.position.z === 7;
  r.run(1);
  const didNotDrift = r.d.getState().position.x === 1 && r.d.getState().position.y === 2 && r.d.getState().position.z === 7;
  ok("manual camera setter clears active scroll motion and remains stable", hadScrollMotion && manualStable && didNotDrift);
  r.d.play("forgiveness");
  const settled = r.run(3);
  ok("preset after manual control starts cleanly and settles", settled.restAt !== null && !r.d.isMoving() && r.d.getPreset() === "forgiveness");
}

console.log(fails ? `\n${fails} FAILED` : "\nall passed");
process.exit(fails ? 1 : 0);
