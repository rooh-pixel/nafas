# 07 — Design System

## Palette
- `--bg-950`: #090A0E
- `--bg-900`: #11131A
- `--panel`: rgba(25, 27, 35, 0.76)
- `--gold-500`: #C6A46A
- `--gold-300`: #E7CCA0
- `--ivory`: #F4EFE6
- `--muted`: #A6A4A0
- `--alert`: #B96A55 (use sparingly)

## Typography
- Use a Persian-capable font with good readability.
- Keep Persian copy RTL; English system labels LTR.
- Use `dir="rtl"` on Persian content blocks and `dir="ltr"` on technical labels.
- Avoid tiny text and long all-caps blocks.

## Components
- Glass panel: subtle border, blur, low-opacity fill, restrained shadow.
- Buttons: clear contrast, generous touch targets, visible focus state.
- Evidence cards: shallow perspective, small tilt, no excessive wobble.
- Phone: dark graphite, warm rim, exact screenshot.

## Motion
- Ease: smooth and deliberate; avoid elastic motion except tiny playful button response.
- No perpetual wobble on text.
- Respect reduced motion.
- Never animate essential text in a way that makes it difficult to read.
