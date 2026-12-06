# 10 — Test Plan

## Functional
- [ ] Intro can reach evidence scene.
- [ ] Evidence scene can reach forgiveness question.
- [ ] Initial question types correctly, then erases, then replacement types.
- [ ] Yes click reaches success exactly once.
- [ ] No clicks advance through all five messages in order.
- [ ] Button scaling stays within viewport and both choices remain usable.
- [ ] Fifth-step behavior does not trap visitor; alternate path exists.
- [ ] Instagram reveal displays the supplied screenshot.
- [ ] Phone and visible profile link open the correct Instagram URL.
- [ ] Replay resets state and animations.

## Visual
- [ ] Persian text is legible and RTL-correct.
- [ ] No clipping on 360px width.
- [ ] Scene transitions do not flash white or jump unexpectedly.
- [ ] Phone screen aligns with its shell.
- [ ] Camera settles during reading moments.

## Accessibility
- [ ] All controls are keyboard operable.
- [ ] Focus indicator visible.
- [ ] Buttons have meaningful labels.
- [ ] 3D canvas is aria-hidden.
- [ ] Reduced-motion mode is usable.
- [ ] Sound is not autoplayed without user gesture.

## Resilience
- [ ] Disable WebGL; full site still works.
- [ ] Disable JavaScript animation libraries; core state logic still works where practical.
- [ ] Resize and rotate device during each scene.
- [ ] Background tab pauses 3D rendering.
- [ ] No console errors or unhandled promise rejections.

## Release gate
Do not mark a phase complete until its acceptance criteria are checked and recorded in
`PROGRESS.md`.
