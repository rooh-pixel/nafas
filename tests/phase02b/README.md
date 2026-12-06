# Phase 02B tests (scroll story)

`python3 -u tests/phase02b/run.py desktop flow` / `resize mobile reduced fallback` (each < 5 min; needs Playwright + Chromium).
Real Chromium, real DOM, real scroll/layout/resize/touch emulation. Three.js is a **recording test double** (`mock_three.js`),
because the pinned CDN build cannot be downloaded in the build sandbox. They prove camera/scroll behaviour, continuity,
reversibility, interaction and fallbacks. They do **not** prove what is drawn, GLSL, colours or GPU performance.
`run.py` serves the project on 127.0.0.1:8767. Old Phase 02 browser tests (`tests/phase02/run.py`) assert preset-driven
behaviour that story mode supersedes and were not re-run; the preset-mode director is covered by `tests/phase02/director_sim.mjs`
and `choreography_sim.mjs` (still passing).
