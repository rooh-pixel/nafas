# Project progress

**Last updated:** 2026-12-05
**Current phase:** 3D Phase 02 implemented; QA corrections applied and deterministic/static checks pass. Real-WebGL rendering and browser-driven end-to-end tests remain unverified in this review environment. Phase 03 not started.

## Completed
- [x] Creative direction (Balanced 3D), ownership boundaries, storyboard, state machine spec, integration contract
- [x] Agent A base implementation (four scenes, state machine, typewriter, DOM animations)
- [x] Direct-forgiveness-entry state bug fixed
- [x] 3D Phase 01 - Environment Foundation (docs/06 "Phase 01 as built")
- [x] 3D Phase 02 - Scene Cinematography (docs/06 "Phase 02 as built")
- [x] QA fix: particle fragment shader uses correctly ordered `smoothstep` edges
- [x] QA fix: manual camera setters clear in-flight scroll parallax state
- [x] QA fix: depth prop narrowed to avoid centre-column overlap in projection review
- [x] QA fix: layout review values synchronized with current config; event/asset docs synchronized

## Phase 01 acceptance - status
| Criterion | Status |
|---|---|
| App works with WebGL off / Three.js failing to load | PASS (real Chromium) |
| Canvas behind DOM, pointer-events none | PASS (mock run) |
| Resize/orientation, pixel ratio cap, mobile profile | PASS vs mock; not on real GPU |
| Reduced motion, no rendering while tab hidden | PASS vs mock |
| No console errors | PASS in tested scenarios |
| Real Three.js r160 renders particles/lights/panels | NOT VERIFIED |
| GLSL particle shader compiles | NOT VERIFIED |
| Mobile performance on real device | NOT VERIFIED |
| Phase 01 tests re-run after Phase 02 changes | NOT DONE |

## Phase 02 acceptance - status
| Criterion (docs/06) | Status |
|---|---|
| Camera director with named presets (intro/evidence/forgiveness/success/instagram) | PASS (mock + node simulation) |
| Scene-change / forgiven / reveal / reset listeners | PASS |
| Every scene transition repeatable | PASS (identical rest poses on a second run; identical at 60/30/10 fps in simulation) |
| Camera settles before long copy is read | PASS by timing (evidence 2.0 s, forgiveness 1.8 s, at rest while the question is read); not judged by eye |
| Reduced motion = instant transitions, no parallax | PASS vs mock (incl. toggling mid-transition) |
| No conflict with GSAP DOM transforms | PASS by construction (no DOM writes); not observed visually |
| Mobile: smaller moves, shorter durations, capped parallax | PASS vs mock; not on a real device |
| Depth props / parallax look right | NOT VERIFIED by eye (geometry reviewed numerically; evidence spread fixed 1.08 -> 0.92) |
| Scroll-linked camera only where useful | PASS vs mock (vertical nudge only, capped, decays) |
| Real-browser visual check | NOT DONE |
| Real Three.js shader compile / GPU output | NOT VERIFIED |
| Phase 02 browser Playwright suite in this review environment | BLOCKED: Playwright browser binary absent; system Chromium policy blocks local URLs |

Tests run 2026-12-05 (mock renderer): fallback 3/3, desktop 31/31, reduced 8/8, resize 8/8, mobile 11/11, `director_sim.mjs` all pass.

## Not yet completed
- [ ] Verify Phase 01 + Phase 02 by eye in a real browser with real Three.js (HANDOFF.md)
- [ ] Re-run Phase 01 tests after the Phase 02 changes
- [ ] Claude 3D Phase 03 (rejection visuals, 3D phone)
- [ ] Final cross-device QA, GitHub Pages deployment verification
- [ ] Vendor Three.js (optional, recommended)
- [ ] Commit baseline

## Notes
- Original open items: fifth rejection wording confirmation; optional audio.
- `ugh:reset` is now documented as an optional replay event in docs/05.
- QA review: `node tests/phase02/director_sim.mjs` PASS (including manual-camera/scroll regression); `node tests/phase02/choreography_sim.mjs` PASS; `python tests/phase02/layout_review.py` PASS with no overlap/backdrop issues; JS syntax, Python compilation, HTML local references and CSS parse checks PASS. Browser/real-GPU checks remain outstanding.

## Cinematic polish (DOM layer) - 2026-12-05
Done: whole-line dissolve + gradual typing, cinema.js/cinema.css (see docs/12). Checked in real Chromium (Three.js blocked/mock): intro, evidence, 3 refusals, success, replay, reduced motion, mobile 390px - no page errors, no horizontal scroll, panel height stable. Phase02 browser suite is timing-sensitive on software raster (different tests fail per run, incl. on the untouched baseline); fps probe after mitigations is close to baseline. Real GPU / real Three.js still NOT verified.

## Mobile Phase M1 - 2026-12-06
Done: `css/mobile.css` + `js/mobile.js` (safe areas, touch targets, phone label sizes, cheaper blur, touch press state, haptics, per-scene theme-color). Checked in headless Chrome at 360/390/430 (fallback path): no overflow, no page errors. Still NOT verified: real phone, real WebGL, haptics. Next owner-phases from the user: M2 cinematic look + per-scene colour shifts; M3 romantic story, apology for last night, flirty tone, heart-melting finale (copy changes need approval per AGENTS.md).

## Mobile Phase M2 - 2026-12-06
Done: `css/grade.css` + `js/grade.js` (per-scene colour grade, grain, light-leak, status-bar colour). Verified in headless Chrome only. Next: M3 (story/copy: apology for last night, flirty tone, finale) needs explicit copy approval per AGENTS.md. Open: tint the 3D lights per grade (js/three, Claude-owned) if wanted.

## Copy rewrite (apology story)
- Story is now 5 acts: signal lost / self-interrogation / confession / proposal / finale (letter, reasons counter, hearts, optional WebAudio music).
- Copy lives in `index.html`, `js/experience-state.js` (Messages) and `js/app.js` (success line). Still exactly 4 `data-scene` sections and 5 rejections.
- Finale is inside `#scene-instagram`; `.scene--instagram.is-dimmed` override keeps the taller scene at full opacity.
- tests/ and docs/03-STORYBOARD.md still describe the old copy.
