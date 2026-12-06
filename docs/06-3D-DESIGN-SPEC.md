# 06 — Balanced 3D Design Specification

## Quality target
Balanced: visually cinematic and clearly three-dimensional, but maintainable by one developer
and performant on typical mobile devices. No custom character modelling.

## Shared environment
- One renderer, one scene, one perspective camera.
- Near-black world background with a subtle warm gradient.
- Sparse particle field, slow drift, low particle count.
- A few large translucent planes or simple geometric frames for depth.
- Warm key light and low-intensity rim/fill lights.
- No expensive real-time reflections or heavy post-processing.
- Canvas fixed behind the DOM and never captures pointer events.

## Camera language
Use short, motivated movements:
- Intro: dolly-in.
- Evidence: slight lateral orbit / push-in.
- Forgiveness: settle into stable centered composition.
- Rejection steps: small reframing and depth shifts, not five huge camera rides.
- Success: gentle crane/pull-back with particle burst.
- Phone: product-style orbit of roughly 10–18 degrees, then settle front-facing.

Avoid continuous camera motion while the visitor is reading.

## Three implementation phases

### Phase 01 — Environment Foundation
Deliver:
- one-time Three.js bootstrap
- renderer, scene, camera
- responsive resize handling
- capped pixel ratio
- ambient/key/rim lighting
- background gradient or simple environment geometry
- sparse particles
- reduced-motion mode
- WebGL failure fallback
- documented `window.Ugh3D` interface

Acceptance:
- no console errors
- stable resize on desktop and mobile
- canvas behind DOM and pointer-events disabled
- app remains functional if WebGL is disabled
- no expensive animation when tab is hidden

### Phase 02 — Scene Cinematography
Deliver:
- camera director with named presets
- scene-change event listeners
- transitions for intro/evidence/forgiveness/success
- restrained parallax/depth props
- scroll-linked camera only where it improves the story
- no changes to DOM content or interaction state

Acceptance:
- every scene transition is repeatable
- camera settles before long copy is read
- reduced-motion uses instant/short transitions
- no conflict with GSAP DOM transforms
- mobile performance remains acceptable

### Phase 03 — Interactive Finale
Deliver:
- rejection-step visual response (1–5)
- success environment transition
- 3D phone shell and screen plane
- phone reveal choreography
- front-facing final phone pose and click-through preserved
- fallback phone presentation if WebGL unavailable

Acceptance:
- each rejection event maps to the correct visual preset
- no changes to the actual buttons or text
- phone screen uses the supplied real screenshot in DOM or a texture only if needed
- link remains a real accessible anchor in DOM
- final scene is stable and readable on mobile

## Phone design specification
- Portrait smartphone, dark graphite body, thin warm metallic edge.
- Rounded corners, restrained side buttons, subtle glass screen.
- Avoid logos, fake app UI or invented profile details.
- The supplied Instagram screenshot is the exact screen content.
- Prefer DOM screen overlay aligned to the 3D shell for crisp text and clickability.
- If a Three.js plane texture is used, keep the real DOM anchor above it for accessibility.
- Phone is a visual invitation, not a required action.

## Performance
- Target 30–60 FPS depending on device; prioritize stable mobile performance over effects.
- Pixel ratio cap: 1.5 mobile, 2 desktop.
- Use requestAnimationFrame only while animation is needed, or pause when hidden.
- No heavy bloom/SSR/refraction pipeline.
- Keep geometry and particle count modest.


---

# Phase 01 as built (2026-12-05)

**Status:** implemented; real-WebGL rendering not yet verified (see PROGRESS.md). Phase 02 is documented below; Phase 03 is NOT implemented.

## Files
Created: `js/three/{three-import,three-config,three-world,environment,lighting,particles,camera-director,index}.js`,
`css/ugh3d.css`, `tests/phase01/*`. Modified: `index.html` (stylesheet link, canvas layer, module script), PROGRESS.md,
HANDOFF.md, docs/06, docs/09, docs/12. Untouched: `experience-state.js`, `event-bus.js`, `app.js`, `dom-animations.js`, `typewriter.js`, `burst.js`, all other CSS.

## Three.js
Version **0.160.0**, `https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js`, imported only in `js/three/three-import.js`. No addons, no other dependencies, no bundler.

## Initialization
1. `index.js` (module, no static Three import) defines frozen `window.Ugh3D` immediately.
2. After `load` + idle, it probes WebGL on a throwaway canvas. No WebGL → fallback, library never downloaded.
3. `import("./three-world.js")` inside try/catch; `createWorld()` builds one renderer, scene, camera, lights, environment, particles.
4. Success: `html.ugh3d-active`, layer fades in, `ugh:3d-ready` dispatched, `whenReady()` resolves with the API.

## Renderer / camera / particles
- Renderer: `alpha: true`, clear alpha 0 (CSS `.ambient` shows through), antialias desktop only, `low-power` on mobile, no stencil, no tone mapping, no post-processing. Pixel ratio cap 2 desktop / 1.5 mobile. FPS cap 60 / 45. Mobile = `(max-width: 820px), (hover: none) and (pointer: coarse)`.
- Camera: PerspectiveCamera, fov 38°, near 0.1, far 80, position (0, 0.4, 9), looking at origin, aspect follows the layer size.
- Lighting: hemisphere + warm key (directional) + ivory rim (directional). No shadows.
- Environment: faint canvas-drawn gold/ember gradient backdrop (z −24), three translucent metallic panels with hairline frames (z −3 … −11). Static.
- Particles: one `THREE.Points`, custom tiny `ShaderMaterial` (per-particle size, GPU drift). 90 desktop / 45 mobile (draw range), size 0.02–0.09 world units, dimmer with depth, deterministic layout (seeded). Reduced motion: frozen.
- Fog: exponential, colour `--bg-950`.

## Lifecycle
Continuous rAF only when: running, tab visible, no reduced motion, context not lost. Hidden tab cancels the loop. Reduced motion → **on-demand** (one frame on resize / camera move / `requestRender()`). Resize via ResizeObserver on the fixed layer (`100lvh`, so mobile URL-bar changes do not resize). Context loss hides the layer (CSS dust returns) and resumes on restore.

## Fallback
No canvas, no WebGL, CDN failure, renderer error, or `dispose()` → layer removed, `html.ugh3d-fallback`, one `console.warn("[Ugh3D] …")`, CSS gradient and dust remain, `whenReady()` resolves `null`.

## Public API — `window.Ugh3D` (frozen)
Safe at any time: before ready / after fallback getters return `null`, actions return `false`.
| Member | Description |
|---|---|
| `version` | `"1.0.0-phase01"` |
| `status` | `"initializing" \| "ready" \| "fallback" \| "disposed"` |
| `isReady()` | boolean |
| `whenReady()` | Promise → API when ready, `null` on fallback; never rejects |
| `getScene()` / `getRenderer()` / `getCamera()` | the single shared objects, or `null` |
| `getThree()` | the pinned Three.js namespace, or `null` |
| `start()` / `stop()` | resume / pause continuous rendering → boolean |
| `isRunning()` | true only while frames are produced continuously |
| `requestRender()` | render one frame soon |
| `setCameraPosition(x,y,z)` | finite numbers, world units → boolean |
| `setCameraTarget(x,y,z)` | look-at point → boolean |
| `setCameraFov(deg)` | clamped 10–100 → boolean |
| `resetCamera()` | defaults from config → boolean |
| `getCameraState()` | `{position, target, fov, aspect}` copy, or `null` |
| `getInfo()` | `{threeRevision,width,height,pixelRatio,profile,reducedMotion,renderMode,particleCount,frames,contextLost,drawCalls}` |
| `dispose()` | frees GPU resources, removes canvas, restores CSS background; irreversible |
Event: dispatches optional `ugh:3d-ready`. Phase 01 listens to **no** `ugh:*` events.

## Known limitations
- Not seen rendering with real Three.js/GPU yet; shader and visual balance unverified.
- Exact-version CDN URL, no SRI possible for module imports; vendoring recommended before release.
- CDN dependency: offline visitors get the CSS fallback.
- Backdrop/panels are laid out for the default camera; Phase 02 camera moves may need panel adjustments.
- Particle x-spread is compressed on portrait screens by a heuristic, not tuned on devices.

---

# Phase 02 as built (2026-12-05)

**Status:** implemented and tested against a mock renderer + a deterministic simulation (see "Tests actually run"). **Not yet seen by eye with real Three.js/WebGL.** Phase 03 is NOT implemented.

## Files
Created: `js/three/choreography.js`, `tests/phase02/{run.py,mock_three.js,director_sim.mjs,README.md}`.
Modified: `js/three/camera-director.js` (presets, tween, scroll parallax), `three-config.js` (`cinematography` block, `environment.props`, `apiVersion 1.1.0-phase02`), `index.js`, `three-world.js`, `environment.js` (wiring, depth props, `setPose`), docs, PROGRESS/HANDOFF/CHANGELOG.
Untouched: `experience-state.js`, `event-bus.js`, `app.js`, `dom-animations.js`, `typewriter.js`, `burst.js`, all DOM/CSS owned by Agent A. No dependencies added.

## Event -> preset (choreography.js)
| Event | Camera preset |
|---|---|
| `ugh:scene-change {scene}` (`intro` / `evidence` / `forgiveness` / `instagram`; `success` accepted) | same-named preset |
| `ugh:forgiven` | `success` |
| `ugh:instagram-reveal` | `instagram` |
| `ugh:reset` (emitted on replay; **not in docs/05**, see HANDOFF) | `intro` |
| `ugh:rejection-step` | ignored (Phase 03) |

- `choreography.js` imports no Three.js and is loaded statically, so an `intro` announced before the 3D world exists is remembered. On `attach()` the visitor gets the opening dolly-in, or an instant jump if they are already further in.
- **Viewport reconciliation:** after scroll has been idle 260 ms, the preset follows the `section[data-scene]` that covers >= 35 % of the viewport. This fixes replay (smooth scroll back to top re-announces evidence/forgiveness) and scrolling back up. Read-only DOM access.

## Presets (`CONFIG.cinematography.scenes`)
Pose = spherical around the look-at point: `az` (deg, + = camera right), `r` (distance), `y` (camera height), `ty` (look-at height). Deltas are measured from `home` (= intro).
| Preset | az | r | y | ty | spread | glow | duration | ease |
|---|---|---|---|---|---|---|---|---|
| intro (start `az 3.5, r 12.8, y 0.05`) | -2.5 | 9.4 | 0.5 | 0.1 | 1 | 1 | 3.0 s | outCubic |
| evidence | 8.5 | 8.3 | 0.4 | 0.05 | 0.92 | 1.15 | 2.0 s | inOutCubic |
| forgiveness | 0.5 | 8.8 | 0.3 | 0 | 0.82 | 0.85 | 1.8 s | outQuart |
| success | -5 | 11.4 | 1.55 | 0.15 | 1.2 | 1.45 | 2.6 s | inOutSine |
| instagram | 0 | 10.6 | 0.9 | 0.1 | 1.1 | 1.3 | 1.6 s | outCubic |

- **Mobile profile:** movement deltas x 0.6, durations x 0.75. **Narrow viewports:** orbit (`az` delta) scaled by `min(1, aspect / (16/9))`, floor 0.4 (so 1440x900 evidence is az 7.4 deg, not 8.5).
- **Rejection steps 1-5 do not move the camera** (Phase 03 owns them). The camera is fully at rest while the forgiveness question is read.
- **Reduced motion / hidden tab / `stop()`:** `play()` snaps in one render; `settle()` finishes a running move; no scroll parallax; on-demand rendering.
- Idempotent: the same preset again does not restart; interrupted transitions start from the current pose (no jump). Resize re-resolves the active preset without animation.

## Depth props and scroll parallax
- **Props:** three hairline frames (`environment.props`) at z +1.6 / -1.4 / -7.5, placed as fractions of the visible half-width so they stay on screen on phones. They never animate by themselves: camera parallax moves them; `spread` (sideways layout) and `glow` (opacity, clamped <= 1) follow the active preset via `onPose`.
- **Scroll parallax:** scrolling nudges camera height by `gain 2.4` per page, capped at 0.55 (desktop) / 0.28 (mobile) world units, then eases back to the preset pose (hold 0.15 s, decay 3.2/s). Scroll is read at most once per frame, only after a scroll event.
- No DOM property is written: everything is Three.js camera/object transforms, so there is no conflict with GSAP-owned DOM transforms.

## Public API additions (`window.Ugh3D`, version `1.1.0-phase02`)
| Member | Description |
|---|---|
| `goToPreset(name, {instant?, force?})` | play a named preset -> boolean (`false` for unknown name / no 3D) |
| `getPresets()` | `["intro","evidence","forgiveness","success","instagram"]` (works in fallback) |
| `getCurrentPreset()` | active preset name, or `null` (manual camera / no 3D) |
| `isCameraMoving()` | true while a tween or scroll offset is non-zero |
| `getCameraState()` | now also `{preset, moving}` |
| `setCameraPosition` / `setCameraTarget` | still work; they clear the active preset until the next `goToPreset` |
Fallback: all actions return `false`, getters `null` (as in Phase 01); the choreographer is destroyed.

## Panel / depth-set layout review against camera moves (numeric, 2026-12-05)
Method: pinhole projection of the three props and three panels for every preset at 1600x900, 1440x900, 390x844 and 844x390, plus backdrop coverage under the largest scroll offset.
- **Backdrop never reveals an edge** at any preset, intro start pose or max scroll offset (worst coverage ratio < 0.98).
- **Fixed:** at `evidence`, spread 1.08 pushed the foreground props off-screen (right prop 0 % visible, left 22 % on 1600x900). Spread is now 0.92: left / right / far prop are 67 / 37 / 100 % visible at 1600x900, 61 / 41 / 100 % at 1440x900, 73 / 75 / 100 % at 390x844, 81 / 57 / 100 % at 844x390.
- **Known, accepted:** the far prop (`z -7.5`) reaches into the content column (about -0.4 NDC) at forgiveness/evidence on desktop. It is a 10-14 % opacity hairline behind a 76 %-opaque glass panel; confirm by eye.
- **Known (pre-existing from Phase 01):** the large side panels sit off-screen on portrait phones (centre of the side panels at |NDC| > 1). Only the centre panel and the props give depth there. Not changed in Phase 02.
- This is geometry only. Visual balance with real lights/materials is **not verified**.

## Tests actually run (2026-12-05)
Real Chromium (SwiftShader) with a **mock Three.js** (`tests/phase02/mock_three.js`), plus a pure-JS simulation of the director:
- `tests/phase02/run.py fallback`: 3/3 pass. `desktop`: 31/31. `reduced`: 8/8. `resize`: 8/8. `mobile`: 11/11 (run section by section; each under ~3 min).
- `node tests/phase02/director_sim.mjs`: all pass (settle times and rest poses at 60/30/10 fps, interrupted transitions, scroll caps and decay, reduced-motion settle, worst-case scroll jump speed <= 6 u/s).
- Test fixes made while getting a first full result (all were test problems, not code defects): rest-waits too short for a slow software rasteriser (the render loop caps `dt` at 100 ms, so animation runs in slow motion at ~1-3 fps); D25/M7 compared against the wrong preset pose after a scroll legitimately switched preset; Z1 expected the 1600x900 azimuth at 1440x900; D18 used a frame-rate-dependent step limit (now a speed limit, derived from the config).
- **Not verified:** real WebGL output, the GLSL particle shader, GPU/mobile performance, anything seen by eye, Phase 01 tests were not re-run after Phase 02 changes.



## Phase 02 QA corrections (2026-12-05)
- Particle fragment shader uses `1.0 - smoothstep(0.0, 0.5, d)`; the previous reversed edge order was undefined GLSL behavior.
- Manual camera control clears scroll-parallax state and refreshes the scroll baseline.
- The far depth prop width is `0.14` (previously `0.22`) to keep it outside the central text column. The updated `tests/phase02/layout_review.py` uses the live configured evidence spread `0.92` and reports no geometric overlap/backdrop issues in its four viewport checks.
- These are source-level / deterministic checks only. Real WebGL shader compilation and visual output remain unverified until checked in a browser with the pinned Three.js module.
