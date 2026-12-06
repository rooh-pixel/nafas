# Phone mockup — visual and integration spec

This is the intended design for the phone reveal. It is a specification for Agent A and Claude,
not a separate fake Instagram UI.

## Appearance
- Portrait device, near-black graphite body.
- Thin warm metallic edge.
- Rounded screen corners and subtle glass reflection.
- Side buttons suggested with simple CSS geometry.
- Slight 3D tilt using CSS perspective for the base version.
- Three.js may later supply the outer shell/camera movement.

## Screen
- Use `assets/instagram-profile.jpg`.
- Preserve the screenshot as supplied; do not regenerate or invent follower counts/profile text.
- `object-fit: contain` or a carefully documented crop that preserves all meaningful profile UI.
- Screen image should remain crisp and responsive.

## Interaction
- A real `<a>` element must open `https://www.instagram.com/roohi_b.dev/`.
- Keep an accessible visible link outside the phone as well.
- The 3D canvas must not intercept pointer events.
