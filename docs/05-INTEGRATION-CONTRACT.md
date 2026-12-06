# 05 — DOM / 3D Integration Contract

## Purpose
Agent A owns experience logic. Claude owns the 3D layer. This contract prevents either agent
from coupling the two layers.

## Required browser event API
Agent A must dispatch `CustomEvent`s on `window`:

```js
window.dispatchEvent(new CustomEvent("ugh:scene-change", {
  detail: { scene: "intro" }
}));

window.dispatchEvent(new CustomEvent("ugh:rejection-step", {
  detail: { step: 1, total: 5 }
}));

window.dispatchEvent(new CustomEvent("ugh:forgiven", {
  detail: {}
}));

window.dispatchEvent(new CustomEvent("ugh:instagram-reveal", {
  detail: {}
}));

// Optional replay/reset event, emitted by the current base app.
window.dispatchEvent(new CustomEvent("ugh:reset", {
  detail: {}
}));
```

Allowed scene IDs:
- `intro`
- `evidence`
- `forgiveness`
- `success`
- `instagram`

Rejection step is an integer from 1 to 5.

## Claude listener contract
Claude listens to these events and animates only the 3D layer:
- `ugh:scene-change`
- `ugh:rejection-step`
- `ugh:forgiven`
- `ugh:instagram-reveal`
- `ugh:reset` (optional; return the 3D camera/environment to the intro pose on replay)

Claude must not mutate the apology state, button labels, button click handlers or text content.

## Optional readiness event
The 3D layer may dispatch:
```js
window.dispatchEvent(new CustomEvent("ugh:3d-ready"));
```
The base app must not depend on this event.

## DOM ownership
- `#experience-root`: owned by Agent A
- `#experience-ui`: owned by Agent A
- `#three-canvas`: owned by Claude; fixed background, `aria-hidden="true"`
- `#phone-screen-content`: owned by Agent A; contains screenshot/image and accessible link
- `.scene-panel`: owned by Agent A
- `data-scene`: set by Agent A for active scene

Claude may add a dedicated wrapper for 3D canvas, but may not restructure the DOM UI.

## CSS ownership
Claude should use namespaced classes such as `.ugh3d-*`.
Do not write to transform properties on DOM elements animated by GSAP.
Use Three.js object transforms for 3D movement.

## Failure behavior
If Three.js fails:
- remove/hide canvas
- leave DOM experience functional
- do not block the intro or interaction
