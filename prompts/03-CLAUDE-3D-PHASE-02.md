# Prompt 03 — Claude: 3D Phase 02 / Scene Cinematography

You are continuing the existing Operation: Un-Ghahr implementation.

## Read
- `AGENTS.md`
- `CLAUDE.md`
- `PROGRESS.md`
- `HANDOFF.md`
- `docs/03-STORYBOARD.md`
- `docs/05-INTEGRATION-CONTRACT.md`
- `docs/06-3D-DESIGN-SPEC.md`

## Preflight
Verify Phase 01 is complete, reviewed and committed. Inspect the actual `window.Ugh3D` API.
Do not assume undocumented functions exist.

## Task
Add cinematic scene choreography to the existing 3D world:
- named camera presets for intro, evidence, forgiveness and success
- listen to `ugh:scene-change`
- restrained dolly, orbit, tracking and settle movements
- subtle depth props/parallax that support the scene
- scroll-linked camera movement only where useful
- stable composition while Persian copy is being read

Do not alter state logic, copy, buttons or DOM structure.
Do not animate the same DOM transform properties that GSAP owns.
Do not add custom character models.

## Acceptance
Check Phase 02 criteria in `docs/06-3D-DESIGN-SPEC.md`.
Test repeat transitions, resize, reduced motion and mobile behavior.
Update progress, handoff and changelog.
