# 09 — Performance and Compatibility

## Required
- Static hosting compatibility (GitHub Pages).
- Responsive from 360px mobile width upward.
- No horizontal overflow.
- No layout shift when typewriter text changes.
- Touch-friendly buttons (minimum 44px target).
- Keyboard focus and visible focus styles.
- `prefers-reduced-motion` support.
- WebGL fallback.
- Avoid blocking page load on Three.js.
- Lazy-load optional audio and noncritical images.

## Suggested implementation
- Load the DOM experience first.
- Initialize Three.js asynchronously after initial render.
- Keep the 3D canvas `pointer-events: none`.
- Reduce particle count and pixel ratio on small screens.
- Pause rendering when `document.visibilityState !== "visible"`.
- If device is low-power or WebGL is unavailable, use CSS background and DOM transitions.

## Acceptance
A visitor must be able to complete the whole experience on a mid-range phone without needing
to wait for 3D assets or enable sound.


## Phase 01 implementation notes (2026-12-05)
- 3D loads after `window.load` + idle via dynamic `import()`; the DOM experience never waits for it.
- WebGL probe happens before the library download.
- Pixel ratio cap 2 desktop / 1.5 mobile; FPS cap 60 / 45; particles 90 / 45 (one draw call for particles, a handful for panels).
- Hidden tab: loop cancelled. Reduced motion: no continuous loop, particles frozen.
- Layer uses `100lvh` to avoid resize churn from mobile browser chrome.
- **Measured:** nothing on a real GPU. Mock-renderer tests confirmed the frame cap (~60 fps ceiling), pause when hidden and on-demand mode. Real frame times, memory and mobile thermals are untested.
