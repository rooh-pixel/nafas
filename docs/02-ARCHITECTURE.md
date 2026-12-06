# 02 — Architecture

## High-level layers

### Layer A: Content and DOM
Owns all text, cards, buttons, phone screen content and accessible labels.
All meaningful text and controls remain HTML, never baked into a WebGL canvas.

### Layer B: Experience logic
Owns scene progression, typewriter, rejection count, button sizing, forgiveness action and
Instagram reveal. It emits events but does not know Three.js internals.

### Layer C: Cinematic DOM animation
GSAP/ScrollTrigger may animate DOM opacity, transforms and scroll-linked elements.
Avoid having GSAP and Three.js write to the same CSS transform property on the same element.

### Layer D: 3D world
One shared Three.js renderer, scene and camera. It provides background environment, particles,
simple geometry, camera motion and the 3D phone shell. It listens to the integration events.

## Suggested source structure
```text
/
├── index.html
├── css/
│   ├── tokens.css
│   ├── layout.css
│   ├── scenes.css
│   ├── components.css
│   └── responsive.css
├── js/
│   ├── app.js
│   ├── experience-state.js
│   ├── typewriter.js
│   ├── dom-animations.js
│   ├── event-bus.js
│   └── three/
│       ├── three-world.js
│       ├── camera-director.js
│       ├── environment.js
│       ├── particles.js
│       └── phone-model.js
├── assets/
│   ├── instagram-profile.jpg
│   └── audio/
├── docs/
└── prompts/
```
Agent A may choose a slightly different structure if it documents the mapping. Do not add a build system.

## Rendering strategy
- Three.js canvas is a fixed background layer, behind the DOM.
- DOM remains the interactive foreground.
- The renderer is initialized once and reused for all scenes.
- Use a small number of meshes and instanced particles where useful.
- Use CSS 3D for cards and buttons; reserve Three.js for shared environment, camera and phone shell.
- If WebGL initialization fails, show the CSS gradient/particle fallback.

## Dependency policy
Keep dependencies minimal:
- Three.js for the 3D world.
- GSAP and ScrollTrigger for timeline/scroll animation, if needed.
- Lenis is optional and should be omitted unless native scrolling plus GSAP cannot meet the design.
- No framework, bundler or package manager required for GitHub Pages.

## Performance targets
- Mobile-first.
- Avoid large textures and high-poly meshes.
- Cap pixel ratio (suggested maximum 1.5 on mobile, 2 on desktop).
- Pause or reduce animation when tab is hidden.
- Respect `prefers-reduced-motion`.
- No perpetual expensive post-processing.
