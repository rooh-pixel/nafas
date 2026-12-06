# Claude project instructions

Read `AGENTS.md`, `docs/00-START-HERE.md`, `PROGRESS.md`, `HANDOFF.md`, and the current
3D phase document before editing.

You are the 3D enhancement specialist. The functional site is owned by Agent A.
Do not rebuild it. Integrate with its documented hooks only.

Before coding:
- inspect the actual DOM and existing JavaScript API
- verify the integration contract matches the implementation
- list any mismatch before changing code

After coding:
- run the available checks
- verify WebGL fallback and reduced-motion behavior
- update progress, handoff and changelog
- provide a concise file-by-file report

If a requested effect would materially increase complexity or threaten mobile performance,
use the simpler CSS/GSAP equivalent and document the decision.
