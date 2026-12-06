# Handoff

## Current state (2026-12-05, end of session)
Base site complete. **3D Phase 01 and Phase 02 are implemented and tested against a mock renderer. Nothing 3D has been seen rendering with real Three.js / WebGL** (the build sandbox has no network, so the pinned CDN build cannot load). Phase 03 NOT started.

Do not touch `experience-state.js`, `event-bus.js`, `app.js`.

## Do next (in order)
1. **Real browser check, by eye (~10 min).** Serve over HTTP (`python3 -m http.server`; ES modules do not load from `file://`). Phase 01 checklist below, then Phase 02:
   - opening dolly-in on load (about 3 s), no jank;
   - Evidence: gentle lateral orbit + push-in, foreground/background hairline frames slide against each other, camera at rest within ~2 s, before the long copy is read;
   - Forgiveness: settles centred, no motion while the question is read; rejection steps 1-5 do NOT move the camera (that is Phase 03);
   - "Yes": crane / pull-back (`success`), then `instagram` when the phone section appears;
   - replay returns to the intro; no stuck motion;
   - scrolling nudges the camera slightly and it eases back;
   - phone: smaller moves, nothing off-screen; `prefers-reduced-motion: reduce`: instant pose changes, no parallax.
   Console: `Ugh3D.getCurrentPreset()`, `Ugh3D.isCameraMoving()`, `Ugh3D.goToPreset("evidence")` are handy.
   The particle fragment shader's reversed `smoothstep` edges were corrected during QA. Real GPU shader compilation still needs a browser/device check.
2. Tune by eye in `js/three/three-config.js` (`cinematography.scenes`, `environment.props`). Open question from the layout review: the far prop (z -7.5) reaches into the content column on desktop (10-14 % opacity hairline behind the glass panel); move `fx` further out if it is visible.
3. Phase 03 (`prompts/04-CLAUDE-3D-PHASE-03.md`): rejection-step visuals (the choreographer already ignores `ugh:rejection-step` on purpose), 3D phone shell. The `instagram` preset is the starting composition for the phone. Then final cross-device QA and GitHub Pages check. Commit a baseline before starting (AGENTS.md git safety).

## Tests (details: `tests/phase02/README.md`, results: docs/06 "Phase 02 as built")
- `python3 -u tests/phase02/run.py fallback | desktop | "reduced resize" | mobile` and `node tests/phase02/director_sim.mjs`: all passed on 2026-12-05 against the MOCK renderer. Run sections one at a time (each < 3 min).
- Phase 01 Playwright tests (`tests/phase01/`) were **not** re-run after Phase 02. In the review environment, Playwright had no managed Chromium binary; system Chromium was present but its managed URLBlocklist blocked local test navigation. The browser tests therefore remain unverified here.
- These tests prove camera paths, timing, events, resize, reduced motion and fallback. They prove nothing about what is drawn, the shader or GPU speed.

## Phase 01 verification (real browser)
1. Console: no errors. `Ugh3D.status` is `"ready"`, `Ugh3D.getInfo()` shows `threeRevision: "160"`.
2. Faint gold dust drifts slowly; faint translucent panels at sides/back; CSS dust hidden.
3. Resize/rotate: no stretching. Emulate `prefers-reduced-motion: reduce`: dust freezes.
4. Block `cdn.jsdelivr.net`: site works, `Ugh3D.status === "fallback"`, one console warning.
5. Complete the apology flow; Instagram link opens.

## Map
- `index.html`: `css/ugh3d.css`, `.ugh3d-layer > canvas#three-canvas` after `.ambient`, `<script type="module" src="js/three/index.js">`.
- `js/three/index.js`: bootstrap, WebGL pre-check, dynamic import, fallback, `window.Ugh3D` (API in docs/06, incl. Phase 02 additions).
- `js/three/three-import.js`: the ONLY file naming Three.js (pinned r160, jsDelivr). Swap to `../vendor/three.module.js` to vendor (recommended before release).
- `js/three/choreography.js`: `ugh:*` events -> presets, viewport reconciliation. No Three.js import.
- `js/three/camera-director.js`: presets, tween, scroll parallax. `js/three/three-config.js`: all numbers.
- Use `await Ugh3D.whenReady()` (resolves `null` on fallback; handle it).

## Doc/code discrepancies (reported, spec not rewritten)
- `ugh:reset` is emitted by the app on replay but is not in `docs/05-INTEGRATION-CONTRACT.md`; the choreographer listens to it (replay -> intro). Please add it to the contract or confirm.
- `ugh:scene-change` with `success` is accepted but the app never emits it; success is driven by `ugh:forgiven`.
- GSAP: `UghAnimations.ensureGsap()` is never called, so the CSS reveal fallback always runs (unchanged).
- Asset references were normalized to the actual `assets/instagram-profile.jpg` file during QA.
- On portrait phones the large side panels (Phase 01) are off-screen; only the centre panel and props give depth there.

## Cinematic layer note
cinema.js only observes `data-act`, `#protocol-step` and `--mood-tension`; it never calls the state machine. Remove the `cine-on` class script in <head> + cinema.css/js to disable it entirely.

## Mobile Phase M1 (2026-12-06)
Added `css/mobile.css` and `js/mobile.js` (both removable with their two tags in `index.html`). Test on a real phone first: safe areas in landscape, haptics (Android only), status-bar colour changing per scene. Copy and state machine untouched; the user's requested story/apology/flirty-tone rewrite is a copy change and belongs to the next phase with explicit approval.

## Mobile Phase M2 (2026-12-06)
`css/grade.css` + `js/grade.js` (removable with the `.ambient__grade` div and two tags). Check by eye on a real phone: colour pools too weak/strong (opacity in `.ambient__grade`), grain cost on low-end phones (`.cine::before`). 3D lighting still uses its own colours.
