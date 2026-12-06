# Phase 01 browser tests (Playwright, Python)

Run from this folder: `python3 run.py` (full, ~4 min) or `python3 run_t4.py` (mobile + reduced motion).
Requires `pip install playwright` + a Chromium build. Serves the project on 127.0.0.1:8765.

**What these prove and do not prove**
- T1/T2 use the real browser: WebGL disabled, and the Three.js CDN request blocked.
- T3/T4 replace the pinned Three.js URL with `mock_three.js`, a recording **test double, not Three.js**.
  They verify bootstrap, DOM layering, resize, pixel-ratio cap, pause/resume, reduced motion, context-loss
  handling, API behaviour and disposal. They do **not** verify GLSL compilation or what is drawn.
