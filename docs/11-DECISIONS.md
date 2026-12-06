# 11 — Architecture Decision Records

## ADR-001: Static vanilla project
Decision: use HTML/CSS/JavaScript without a framework.
Reason: GitHub Pages deployment, low setup burden, easy handoff between agents.

## ADR-002: Functional base before 3D
Decision: Agent A completes the working site before Claude begins.
Reason: protects core behavior from expensive visual iteration and makes failures isolated.

## ADR-003: Separate logic and 3D layer
Decision: browser CustomEvents form the integration boundary.
Reason: each agent can work independently without rewriting the other's code.

## ADR-004: Balanced 3D
Decision: one shared Three.js environment, simple geometry, particles, camera choreography.
Reason: cinematic result without character modelling or heavy asset production.

## ADR-005: DOM remains the UI
Decision: all text, buttons and Instagram link remain HTML.
Reason: crisp Persian typography, accessibility, clickability and responsive behavior.

## ADR-006: Phone shell plus real screenshot
Decision: 3D shell with DOM screenshot overlay.
Reason: maintainable, accurate, clickable, no fake profile UI.

## ADR-007: Playful, non-coercive interaction
Decision: humorous repeated “No” sequence, but preserve an escape/alternative.
Reason: keep the joke fun without making the recipient feel trapped or pressured.
