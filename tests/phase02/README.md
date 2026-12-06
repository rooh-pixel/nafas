# Phase 02 tests

Three.js is **replaced by a recording test double** (`mock_three.js`). These tests measure the camera path handed to
`render()`, timing, events, resize, reduced motion and mobile behaviour. They do **not** verify what is drawn, the
GLSL shader or GPU performance.

## Run (each command stays under ~3 minutes; run sections one at a time on a slow machine)
```
python3 -u tests/phase02/run.py fallback
python3 -u tests/phase02/run.py desktop
python3 -u tests/phase02/run.py reduced resize
python3 -u tests/phase02/run.py mobile
node tests/phase02/director_sim.mjs        # deterministic director simulation, no browser
node tests/phase02/choreography_sim.mjs   # event mapping / lifecycle, no browser
python3 tests/phase02/layout_review.py    # projection / overlap review, no browser
```
Needs Playwright + Chromium (`pip install playwright && playwright install chromium`). The script serves the project on
`127.0.0.1:8766`; if a dead run left that port busy, kill the old process first.

## Notes
- The render loop caps `dt` at 100 ms per frame so a stall never makes the camera jump. On a slow software rasteriser
  (1-3 fps) animations therefore run in slow motion: the tests wait for `Ugh3D.isCameraMoving()` to become false with
  `REST_TIMEOUT` (30 s) instead of sleeping fixed times, and measure smoothness as a **speed** (units per simulated
  second), not as a per-sample step.
- `director_sim.mjs` drives `camera-director.js` directly with fixed `dt` (60 / 30 / 10 fps) and is the frame-rate-independent
  check for settle times, repeatability, scroll caps and discontinuities.
- `layout_review.py` (pure Python, prints per-preset prop/panel/backdrop geometry) is the numeric layout review quoted in docs/06.
- Click flows use the real UI (`flow_to`); the typewriter makes a full flow take 10-20 s, which is why sections are split.
