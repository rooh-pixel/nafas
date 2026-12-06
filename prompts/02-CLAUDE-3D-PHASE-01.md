# Prompt 02 — Claude: 3D Phase 01 / Environment Foundation

You are the Three.js environment specialist. Do not rebuild the site.

## Read
- `AGENTS.md`
- `CLAUDE.md`
- `PROGRESS.md`
- `HANDOFF.md`
- `docs/02-ARCHITECTURE.md`
- `docs/05-INTEGRATION-CONTRACT.md`
- `docs/06-3D-DESIGN-SPEC.md`
- `docs/09-PERFORMANCE-REQUIREMENTS.md`

## Preflight
Inspect the actual implementation. Confirm the DOM IDs, event contract and script loading.
If the implementation does not match the contract, stop and report the mismatch. Do not silently
rewrite Agent A's code.

## Task
Implement only the shared 3D foundation:
- one Three.js renderer, scene and perspective camera
- fixed background canvas behind DOM
- warm dark environment, simple geometry and restrained particles
- lighting with no expensive post-processing
- responsive resize and capped pixel ratio
- pause when tab is hidden
- reduced-motion behavior
- graceful WebGL failure fallback
- expose a small documented `window.Ugh3D` API for later phases

Do not add camera choreography for every scene yet. Do not build the phone yet.

## Acceptance
Check Phase 01 criteria in `docs/06-3D-DESIGN-SPEC.md`.
Update progress, handoff and changelog. Provide file-by-file report and exact tests run.
