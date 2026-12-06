# QA Fix Report — Operation: Un-Ghahr

## Scope
This is a targeted repair of the supplied Phase 03 ZIP. It does not replace the existing Three.js architecture, story director, application state machine, copy, or Instagram destination.

## Repairs applied

1. **Evidence DOM handoff is no longer unconditional.** The startup code no longer immediately adds `ugh3d-cards-on`. `three-world.js` now hands off the visible HTML evidence list only while at least one projected 3D card is actually visible in the evidence viewport. Reduced-motion and projection/fallback cases keep the HTML evidence available.
2. **Evidence overlay dimensions corrected.** The overlay anchor previously projected a default 1×1 world-space quad while the actual evidence card is 2.6×1.6 world units. The anchor now accepts optional `worldW`/`worldH`, and evidence cards pass their real dimensions. This fixes the mismatch between the 3D card and its DOM text overlay.
3. **Evidence text sizing corrected.** Font-size percentages were documented as percentages of card height, but CSS font-size percentages are relative to the parent font size. They produced extremely small text. Quote and metadata now use responsive, readable `clamp()` sizes.
4. **Hologram particle storm reduced.** Desktop/mobile particle budgets changed from 2400/1100 to 920/420; scatter volume and particle size were reduced; point-size cap reduced from 26px to 10px.
5. **Shader edge smoothing corrected.** Reversed `smoothstep` edges in the hologram and evidence-dissolve fragment shaders were replaced with defined ascending-edge expressions.
6. **Phone composition adjusted.** Desktop phone position is offset from the centre line to leave the success headline/copy clear. Portrait layouts move the phone below the copy instead of placing it over the headline.
7. **Environment clutter reduced.** Story gate, floor-grid, and halo opacities were lowered to make them depth cues rather than dominant graphic overlays.
8. **Phone drag surface clarified.** The phone screen uses a dedicated touch manipulation surface; normal page scrolling remains available outside the phone.

## Checks run

- JavaScript syntax check: **21/21 files passed** using `node --check`.
- Static source assertions: passed for conditional evidence handoff, anchor world dimensions, reduced particle budget, phone offset, corrected shader expression, and preservation of the real Instagram URL.
- No Chromium/Chrome executable was available in this environment. Therefore **real browser interaction, WebGL shader compilation, and visual composition have not been verified here**.

## Important clarification

`ERROR 404: FORGIVENESS NOT FOUND.` is literal authored copy in `index.html` (`.error-banner`), not a browser/network 404. It is part of the Evidence scene's visual narrative.

## Remaining validation

Run locally with `py -m http.server 8000`, open `http://localhost:8000`, and verify the three evidence cards, hologram convergence, phone composition, touch/mouse drag, scroll reversal, reduced-motion, and WebGL fallback on an actual browser/device.
