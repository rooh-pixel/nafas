# Changelog

## 2026-12-05 — Planning pack 1.0
- Selected Balanced 3D direction.
- Defined Agent A / Claude ownership boundaries.
- Defined four-scene storyboard.
- Defined five-step rejection interaction.
- Defined 3D integration event contract.
- Defined three Claude 3D phases and acceptance criteria.
- Added project handoff and prompt pack.


## 2026-12-05 — 3D Phase 01: Environment Foundation
- Added `js/three/*` (8 modules), `css/ugh3d.css`, `tests/phase01/`.
- `index.html`: stylesheet link, `.ugh3d-layer > #three-canvas`, `<script type="module" src="js/three/index.js">`.
- Three.js 0.160.0 pinned via jsDelivr in `js/three/three-import.js`.
- Public API `window.Ugh3D` documented in docs/06.
- No changes to state machine, event bus, app.js, Persian copy, or buttons.
- Tests: real-browser fallback (WebGL off, CDN blocked) and mock-renderer wiring tests pass; **real WebGL rendering unverified**.
- Phase 03 not implemented; Phase 02 see entry below.


## 2026-12-05 — 3D Phase 02: Scene Cinematography
- Added `js/three/choreography.js` (event -> camera preset mapping, viewport reconciliation, scroll source).
- Extended `camera-director.js` (presets, tween, idempotent `play`, resize re-resolve, `settle`, transient scroll parallax); added `cinematography` and `environment.props` to `three-config.js`; `environment.js` got three hairline depth props and `setPose`.
- `Ugh3D` API 1.1.0-phase02: `goToPreset`, `getPresets`, `getCurrentPreset`, `isCameraMoving`, `getCameraState` (+ preset/moving).
- Layout review against camera moves: evidence `spread` 1.08 -> 0.92 (foreground props were off-screen). Documented in docs/06 "Phase 02 as built".
- Tests: `tests/phase02/run.py` (mock renderer; fixed four test-side problems: slow-machine rest timeouts, wrong preset in D25/M7, 1440x900 azimuth in Z1, frame-rate-dependent step limit in D18) and `director_sim.mjs` (deterministic). All pass. Real WebGL rendering still unverified; Phase 01 tests not re-run.
- No changes to state machine, event bus, app.js, Persian copy or buttons. No dependencies added. Phase 03 not started.


## 2026-12-05 — Phase 02 QA review and corrections
- Corrected the particle fragment shader's reversed `smoothstep` edges.
- Manual camera setters now clear any in-flight scroll parallax and reset the scroll baseline, preventing a stale `isMoving()` state.
- Narrowed the far depth prop (`fw: 0.22` -> `0.14`) so projection review no longer shows intrusion into the central text column.
- Updated the geometry review script to use the current evidence spread (`0.92`) and current prop width (`0.14`).
- Added deterministic choreography event/lifecycle coverage; extended director simulation with the manual-camera/scroll regression.
- Synchronized replay-event and Instagram JPG references in docs/starter files.
- Checks run in this review: director simulation PASS, choreography simulation PASS, layout projection PASS (no issues), JavaScript syntax PASS, Python test-file compilation PASS, local HTML references PASS, CSS parsing PASS. Playwright browser suite and real WebGL shader/GPU output could not be run in this environment; no claim of real-GPU verification is made.

## Cinematic polish (DOM layer)
- typewriter: `replace()` now dissolves the whole line at once (word-wave blur/lift, ~0.35 s) instead of erasing letter by letter; new `dissolve()`; punctuation pauses; `is-typing` "hot ink" glow. `erase()` kept for compatibility.
- app.js: eraseDelay 0, shorter start delay after a dissolve; version 1.1.0.
- NEW js/cinema.js + css/cinema.css: letterbox curtain (opens on load, tightens with tension, flash + anamorphic flare on forgiveness, rewind on replay), decode effect for `[data-decode]` text, soft-wipe mission line, evidence-card wipe (RTL, staggered by cinema.js) + verdict stamp, panel hit on each refusal, cursor light, magnetic buttons, press ripple, button sheen.
- index.html: `cine-on` switch in head, `.cine` layer, `data-decode` attributes, intro `--reveal-delay`.
- Reduced motion: no curtain, no clip/decode/hit; typewriter instant. Fail-safes: CSS opens the curtain after 3.5 s; cards only hidden when cinema.js sets `cine-ready`.
- Finding: `UghAnimations.ensureGsap()` is never called, so DOM reveals always use the CSS path.


## 2026-12-06 — Mobile Phase M1: phone polish
- Added `css/mobile.css` (loaded last, additive only) and `js/mobile.js` (listens to `ugh:*` events only).
- CSS: safe-area insets (notch / home bar / landscape cutouts), 48px+ touch targets (quiet buttons, scroll cue, choices), readable label sizes on phones, one-line protocol header on 360px, lighter `backdrop-filter` blur on phone-class devices, `:active` feedback instead of hover on touch, no pull-to-refresh / double-tap zoom.
- JS: haptics on rejection steps / forgiven / Instagram reveal (Vibration API; absent on iOS; skipped for reduced motion); `theme-color` follows the current scene.
- `index.html`: 4 mobile meta tags, one stylesheet link, one script tag. No changes to `app.js`, `experience-state.js`, `event-bus.js`, 3D modules, copy or buttons. No dependencies added.
- Checks actually run: headless Chrome at 360x740, 390x844, 430x932 with Three.js CDN blocked (fallback path): no horizontal scroll, no touch target under 44px, no page errors, theme-color updates; screenshots of intro and protocol reviewed. `node --check` on mobile.js/app.js, `director_sim.mjs` and `choreography_sim.mjs` pass.
- NOT verified: real iPhone/Android device, real WebGL, haptics on a physical phone, Playwright suites in `tests/`.


## 2026-12-06 — Mobile Phase M2: cinematic grading + per-scene colour shifts
- Added `css/grade.css` and `js/grade.js`; `index.html`: one `<div class="ambient__grade">` inside `.ambient`, one stylesheet link, one script tag. Removed the theme-color code from `js/mobile.js` (now owned by grade.js, scroll-driven).
- Grading: `html[data-grade]` = intro (ember red) / evidence (cold steel) / forgiveness (dusk violet, warms toward rose with `--mood-tension`) / finale (sunset amber-rose, after "yes" or in the Instagram scene). Colour pools cross-fade via registered `@property` colours; panel/card borders, act-label rule and the status-bar `theme-color` follow the grade.
- Cinema extras (inside `.cine`, only when `cine-on`): animated film grain (very light on phones) and a one-shot warm light-leak streak on every scene change. Reduced motion: colours still change, grain/leak/drift are off.
- No changes to state machine, event bus, app.js, 3D modules, copy or buttons. No dependencies.
- Checks run: headless Chrome 390x844 (Three.js blocked): grade/theme-color/`--g-a` correct for intro, evidence, forgiveness and finale; refusals and "yes" flow works; no horizontal scroll; no page errors; `node --check` passes. Not verified: real phone, real WebGL (3D lights are NOT re-tinted per grade), grain/leak performance on a physical phone.
