# AGENT RULES — Operation: Un-Ghahr

## Shared rules
- Treat `docs/` as the source of truth. If code conflicts with the docs, report the conflict;
  do not silently rewrite the spec.
- Before editing, inspect the existing project and read `PROGRESS.md`, `HANDOFF.md`,
  `docs/02-ARCHITECTURE.md`, and the task-specific spec.
- Make the smallest coherent change. Do not rewrite unrelated files.
- Do not add frameworks, build tools, dependencies, assets, or services without approval.
- Keep the project deployable as a static GitHub Pages site.
- No API keys, backend, database, authentication, analytics, or external user tracking.
- Use semantic HTML and accessible controls. Buttons must be real buttons.
- All visible Persian copy must be RTL-aware. Mixed Persian/English labels must render cleanly.
- Support desktop and mobile, keyboard navigation, touch, and `prefers-reduced-motion`.
- The experience must remain usable if WebGL or Three.js fails.
- Never claim a test passed unless it was actually run.

## Ownership boundaries

### Agent A — Base implementation owner
Owns:
- HTML structure and all content
- CSS layout and responsive behavior
- apology state machine and interaction logic
- typewriter effect
- buttons and Instagram link
- accessible fallback and reduced-motion behavior
- integration hooks/events documented in `05-INTEGRATION-CONTRACT.md`
- tests and functional QA

Must NOT:
- implement elaborate Three.js scenes or camera choreography
- introduce custom character modelling
- replace the agreed story/copy without approval

### Claude — 3D enhancement owner
Owns only:
- Three.js scene, renderer, camera, lights, particles and 3D props
- cinematic camera choreography
- 3D transitions and 3D phone reveal
- performance tuning of the 3D layer

Must NOT:
- rewrite apology state logic
- change Persian copy or button semantics
- replace the DOM UI with canvas-rendered text/buttons
- alter routing, state machine, or core event names
- add character modelling, rigging, skeletal animation, or external asset pipelines
- introduce a framework or bundler

## Required completion report after every task
Update:
1. `PROGRESS.md`
2. `HANDOFF.md`
3. `docs/12-CHANGELOG.md`

Report:
- files created/modified
- implementation summary
- tests actually run and results
- known issues
- exact next task
- dependencies added/removed (normally none)

## Git safety
- Work on a dedicated branch or commit checkpoint before each Claude 3D phase.
- Never overwrite a working baseline without a recoverable commit.
- Each Claude phase must be independently reviewable and reversible.
