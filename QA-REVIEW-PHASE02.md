# Phase 02 independent QA review — 2026-12-05

## Verdict

**Code-level review: PASS after the corrections below. Final Phase 02 acceptance remains conditional on a real-browser visual check with the actual Three.js r160 module and GPU. Do not start Phase 03 until that check is complete.**

## Corrections applied

1. `js/three/particles.js`: corrected the fragment-shader falloff from reversed `smoothstep(0.5, 0.0, d)` to `1.0 - smoothstep(0.0, 0.5, d)`. Reversed edges are undefined GLSL behavior.
2. `js/three/camera-director.js`: manual camera setters now clear an in-flight scroll-parallax offset, clear its dirty state, and refresh the scroll baseline. This prevents `isMoving()` from remaining true while manual mode prevents `advance()` from running.
3. `js/three/three-config.js`: narrowed the far depth prop from `fw: 0.22` to `fw: 0.14` to keep it out of the central text column.
4. `tests/phase02/layout_review.py`: synchronized its hard-coded evidence spread with the actual config (`0.92`) and its far-prop width (`0.14`). The previous script still used stale values and produced misleading overlap results.
5. Added `tests/phase02/choreography_sim.mjs` to check pre-ready scene intent, event-to-preset mapping, ignored rejection events, reset, and listener cleanup.
6. Extended `tests/phase02/director_sim.mjs` with a regression test for manual camera control during scroll parallax.
7. Synchronized the optional `ugh:reset` integration-contract documentation and the Instagram screenshot references to the actual `.jpg` asset.

## Checks run in this review environment

- `node tests/phase02/director_sim.mjs`: PASS, including 60/30/10 fps transition timing, repeatability, interrupted transitions, scroll caps/decay, reduced motion, manual-camera regression.
- `node tests/phase02/choreography_sim.mjs`: PASS.
- `python tests/phase02/layout_review.py`: PASS; no backdrop-edge or prop/text-column overlap issues across the four configured viewports.
- `node --check` on project JS and test JS: PASS.
- `python -m compileall -q tests`: PASS.
- HTML local `src`/`href` references and unique Three.js module entry: PASS.
- CSS parsing with tinycss2: PASS.
- `js/app.js`, `js/experience-state.js`, and `js/event-bus.js` are byte-identical to the Phase 01 ZIP; the base apology logic was not changed.

## Checks not completed

- The Playwright browser suite could not be executed here. The Playwright-managed Chromium binary is absent. A system Chromium binary exists, but its managed URL block policy prevents navigating to the local test server (`ERR_BLOCKED_BY_ADMINISTRATOR`).
- Real Three.js r160 shader compilation, real WebGL rendering, GPU performance, and visual balance were not independently verified in this environment.
- The user's earlier browser diagnostics showed Three.js revision 160, `status: ready`, 6,478+ rendered frames, 11 draw calls, 45 mobile particles, and no lost WebGL context. Those values confirm that the user's renderer initialized and issued draw calls, but they do not alone prove that the shader's particles or the camera choreography are visually correct.

## Required owner check before Phase 03

Serve this corrected project over HTTP and verify in the user's Chrome:

1. `Ugh3D.status` is `ready`, `Ugh3D.getInfo().threeRevision` is `160`, and there are no shader compile errors in Console.
2. Intro dolly-in is visible and smooth.
3. Evidence lateral orbit / depth parallax is visible and settles before the text is read.
4. Forgiveness settles centrally and remains still during the question and rejection sequence.
5. Yes triggers success pull-back, followed by the Instagram camera preset.
6. Replay returns to intro; scroll parallax settles; resize/orientation and reduced-motion behave correctly.
7. Blocking `cdn.jsdelivr.net` leaves the normal CSS fallback and the apology flow usable.

If all seven pass, Phase 02 can be accepted and Phase 03 may begin. If not, capture Console errors and a short screen recording before changing more code.
