/**
 * three-config.js — every tunable number of the 3D layer lives here.
 * Treat as read-only at runtime (deep-frozen). Units: world units unless noted.
 * Palette follows docs/07-DESIGN-SYSTEM.md (tokens.css).
 */
function deepFreeze(obj) {
  Object.keys(obj).forEach((k) => {
    if (obj[k] && typeof obj[k] === "object") deepFreeze(obj[k]);
  });
  return Object.freeze(obj);
}

export const CONFIG = deepFreeze({
  apiVersion: "1.1.0-phase02",

  camera: {
    fov: 38, // degrees, vertical. Natural, slightly telephoto: little distortion.
    near: 0.1,
    far: 80, // farthest content is the backdrop at z = -24 (33 units away)
    position: { x: 0, y: 0.4, z: 9 },
    target: { x: 0, y: 0, z: 0 },
    fovMin: 10,
    fovMax: 100
  },

  renderer: {
    antialias: { desktop: true, mobile: false },
    maxPixelRatio: { desktop: 2, mobile: 1.5 },
    maxFps: { desktop: 60, mobile: 45 }
  },

  // "Mobile" profile: small viewport OR a touch-first device.
  mobile: { mediaQuery: "(max-width: 820px), (hover: none) and (pointer: coarse)" },

  colors: {
    fog: 0x090a0e, // = --bg-950
    gold: 0xc6a46a, // = --gold-500
    goldSoft: 0xe7cca0, // = --gold-300
    ivory: 0xf4efe6, // = --ivory
    // rgb triplets for the canvas-drawn backdrop gradient
    goldRgb: "198,164,106",
    emberRgb: "185,106,85" // = --alert, used very faintly
  },

  fog: { density: 0.032 },

  lighting: {
    hemisphere: { sky: 0x2b2620, ground: 0x0b0c11, intensity: 0.7 },
    key: { color: 0xffd8a0, intensity: 2.4, position: { x: 5, y: 6, z: 7 } },
    rim: { color: 0xf4efe6, intensity: 0.9, position: { x: -7, y: 2.5, z: -5 } }
  },

  environment: {
    backdrop: {
      z: -24,
      opacity: 0.55,
      textureSize: 256,
      viewMargin: 1.6 // oversize so Phase 02 camera moves never reveal an edge
    },
    // Large translucent panels with a hairline frame. Pure depth cues.
    panels: [
      { w: 7, h: 10, x: -5.6, y: 0.4, z: -3, ry: 0.34, opacity: 0.07 },
      { w: 8, h: 11, x: 6.2, y: -0.4, z: -6.5, ry: -0.3, opacity: 0.05 },
      { w: 13, h: 7.5, x: 0.4, y: 1.2, z: -11, ry: 0.04, opacity: 0.04 }
    ],
    panelMaterial: { metalness: 0.7, roughness: 0.25 },
    frameOpacity: 0.16,
    // Panels move toward the centre on narrow (portrait) screens.
    layout: { referenceAspect: 16 / 9, minScale: 0.5 },
    // Phase 02 depth props: hairline frames only (no fill, no animation of their own).
    // Positions are fractions of the visible half-width at the prop's depth, so they
    // stay on screen on portrait phones. Camera parallax is what moves them.
    // fx: centre (-1 left edge .. 1 right edge), fw: width as a fraction of the visible
    // width, h/y: world units, ry: yaw in radians.
    props: {
      enabled: true,
      items: [
        { fx: -0.92, fw: 0.14, h: 8, y: 0.2, z: 1.6, ry: 0.22, opacity: 0.24 }, // foreground
        { fx: 0.92, fw: 0.18, h: 10, y: -0.3, z: -1.4, ry: -0.2, opacity: 0.18 }, // mid
        { fx: -0.78, fw: 0.14, h: 11, y: 0.5, z: -7.5, ry: 0.12, opacity: 0.12 } // far
      ]
    }
  },

  // Phase 02 — scene cinematography. A pose is spherical around the look-at
  // point: az (deg, + = camera to the right), r (distance), y (camera height),
  // ty (look-at height). spread/glow shape the depth props (see environment.js).
  cinematography: {
    home: { az: -2.5, r: 9.4, y: 0.5, ty: 0.1 }, // = intro rest pose; deltas are measured from here
    lateral: { referenceAspect: 16 / 9, min: 0.4 }, // orbit shrinks on narrow viewports
    mobile: { motionScale: 0.6, durationScale: 0.75 }, // shorter, smaller moves on the mobile profile
    backdropReferenceZ: 13.5, // backdrop is sized for the farthest camera position
    scenes: {
      // Dolly-in (also the replay rest pose). Starts farther back and slightly right.
      intro: { az: -2.5, r: 9.4, y: 0.5, ty: 0.1, spread: 1, glow: 1, duration: 3.0, ease: "outCubic",
        from: { az: 3.5, r: 12.8, y: 0.05, ty: 0.1 } },
      // Lateral orbit + push-in: foreground and background layers visibly slide against each other.
      // spread 0.92 (not >1): the +8.5deg orbit already shifts the foreground props toward the screen
      // edges; at 1.08 the right one was fully off-screen on desktop (layout review, docs/06).
      evidence: { az: 8.5, r: 8.3, y: 0.4, ty: 0.05, spread: 0.92, glow: 1.15, duration: 2.0, ease: "inOutCubic" },
      // Settle: orbit back to centre, props draw in and dim so the single panel owns the frame.
      forgiveness: { az: 0.5, r: 8.8, y: 0.3, ty: 0, spread: 0.82, glow: 0.85, duration: 1.8, ease: "outQuart" },
      // Crane / pull-back on ugh:forgiven. Warmer, wider depth set.
      success: { az: -5, r: 11.4, y: 1.55, ty: 0.15, spread: 1.2, glow: 1.45, duration: 2.6, ease: "inOutSine" },
      // Final calm composition once the phone section is revealed (Phase 03 builds on this).
      instagram: { az: 0, r: 10.6, y: 0.9, ty: 0.1, spread: 1.1, glow: 1.3, duration: 1.6, ease: "outCubic" }
    },
    // Transient scroll parallax: scrolling nudges the camera vertically (world units per
    // full-page of scroll), then it eases back to the preset pose once scrolling stops.
    scroll: {
      enabled: true,
      gain: 2.4,
      max: { desktop: 0.55, mobile: 0.28 },
      response: 6, // 1/s, follows the target
      hold: 0.15, // s of no scrolling before the offset starts returning
      decay: 3.2 // 1/s, return speed (offset < 2 mm after ~2 s)
    }
  },

  particles: {
    count: { desktop: 90, mobile: 45 },
    seed: 20261205, // deterministic layout
    volume: { x: 15, y: 8.5, zNear: 2, zFar: -14 }, // camera sits at z = 9
    size: { min: 0.02, max: 0.09 }, // world-space diameter
    alpha: { min: 0.3, max: 0.75 }, // before depth fade
    depthFade: 0.45, // farthest particles keep this fraction of their alpha
    drift: { amplitude: 0.55, speedMin: 0.05, speedMax: 0.16 }, // speed in rad/s
    opacity: 0.9,
    maxPointPx: 24,
    minXScale: 0.22 // x-spread multiplier floor on very narrow viewports
  },

  // prefers-reduced-motion: particles are frozen and rendering becomes
  // on-demand (one frame per resize / API request) instead of continuous.
  reducedMotion: { driftScale: 0 }
});
