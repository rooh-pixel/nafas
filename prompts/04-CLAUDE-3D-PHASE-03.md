# Prompt 04 — Claude: 3D Phase 03 / Interactive Finale

You are completing the 3D enhancement layer. Do not rebuild the application.

## Read
- `AGENTS.md`
- `CLAUDE.md`
- `PROGRESS.md`
- `HANDOFF.md`
- `docs/03-STORYBOARD.md`
- `docs/04-INTERACTION-STATE-MACHINE.md`
- `docs/05-INTEGRATION-CONTRACT.md`
- `docs/06-3D-DESIGN-SPEC.md`
- `docs/08-ASSET-MANIFEST.md`

## Preflight
Verify Phase 01 and Phase 02 are reviewed and committed.
Inspect the actual event payloads and existing phone DOM. Do not invent API methods.

## Task
Implement:
- visual response for rejection steps 1–5 via `ugh:rejection-step`
- success transition via `ugh:forgiven`
- Instagram reveal via `ugh:instagram-reveal`
- 3D phone shell and restrained product reveal
- phone rotation, settle and lighting
- DOM screenshot overlay alignment
- clickable real DOM link preserved above/around the 3D presentation
- graceful fallback when WebGL is unavailable

The phone must not contain invented profile details. Use the supplied screenshot.
Do not modify the actual apology buttons, labels, text or state machine.

## Acceptance
Check Phase 03 criteria in `docs/06-3D-DESIGN-SPEC.md`.
Test mobile, screenshot alignment, link clickability, reduced motion and WebGL fallback.
Update progress, handoff and changelog.
