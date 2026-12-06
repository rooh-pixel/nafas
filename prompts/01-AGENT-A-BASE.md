# Prompt 01 — Agent A: Build the Functional Base

You are the base implementation engineer for Operation: Un-Ghahr.

## Mandatory reading
Read:
- `AGENTS.md`
- `docs/00-START-HERE.md`
- `docs/01-PROJECT-BRIEF.md`
- `docs/02-ARCHITECTURE.md`
- `docs/03-STORYBOARD.md`
- `docs/04-INTERACTION-STATE-MACHINE.md`
- `docs/05-INTEGRATION-CONTRACT.md`
- `docs/07-DESIGN-SYSTEM.md`
- `docs/09-PERFORMANCE-REQUIREMENTS.md`
- `docs/10-TEST-PLAN.md`

## Mission
Build the complete, working static website using vanilla HTML, CSS and JavaScript.
Do not implement elaborate Three.js scenes. The site must be fully usable before 3D enhancement.

## Required implementation
1. Create the project structure documented in `docs/02-ARCHITECTURE.md`.
2. Build all four scenes and their copy.
3. Implement the typewriter and erase sequence.
4. Implement the five rejection messages in the exact order in the storyboard.
5. Implement the “No” shrink / “Yes” grow progression without making controls inaccessible.
6. Implement the success transition and Instagram reveal.
7. Build a responsive CSS phone mockup with the supplied screenshot slot:
   `assets/instagram-profile.jpg`.
8. Make the phone and a separate visible link open:
   `https://www.instagram.com/roohi_b.dev/`
9. Dispatch all integration events exactly as defined in
   `docs/05-INTEGRATION-CONTRACT.md`.
10. Add reduced-motion and no-animation fallback.
11. Add a replay/reset path and a non-trapping alternative after the fifth rejection.
12. Do not add dependencies beyond the approved stack. If GSAP is used, pin a specific version.

## Quality bar
- polished typography and spacing
- mobile-first
- no horizontal overflow
- all buttons work by mouse, touch and keyboard
- no console errors
- no fake Instagram interface; use the supplied screenshot
- no custom character model
- no WebGL dependency for core functionality

## Work protocol
- Inspect repository before editing.
- If the repo is empty, create the structure.
- If any requirement conflicts with the existing code, report it before making a destructive change.
- Work in small coherent steps.
- Do not stop after scaffolding; complete the working experience.

## Final deliverables
- working project
- `PROGRESS.md` updated
- `HANDOFF.md` updated for Claude Phase 01
- `docs/12-CHANGELOG.md` updated
- file-by-file summary
- tests actually run and their results
- list of unresolved issues

Do not claim completion if the site has not been run and tested.
