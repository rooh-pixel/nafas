# 04 — Interaction State Machine

## States
- `intro`
- `evidence`
- `forgiveness_intro`
- `forgiveness_question`
- `rejection_1` ... `rejection_5`
- `forgiven`
- `instagram_reveal`

## Transitions
- intro -> evidence: intro sequence completed / continue action
- evidence -> forgiveness_intro: evidence sequence completed
- forgiveness_intro -> forgiveness_question: question panel ready
- forgiveness_question -> rejection_1: No clicked
- rejection_n -> rejection_(n+1): No clicked, while n < 5
- rejection_5 -> forgiveness_question or stay: optional non-forgiveness path
- any forgiveness question/rejection state -> forgiven: Yes clicked
- forgiven -> instagram_reveal: success transition completed

## Invariants
- Only one active state at a time.
- Prevent double-click races while a transition is running.
- Text updates must not cause layout jumps; reserve a sensible text area.
- Buttons remain keyboard accessible.
- The “No” button is never a pointer-evasion prank.
- Instagram link is available only as an invitation after the success scene, but can also be
  exposed in a normal footer if needed for accessibility.
- State logic must work without GSAP or Three.js.

## Suggested state data
```js
const rejectionMessages = [
  "خاله ناز نکن دیگه😥",
  "ببین چقد زحمت کشیدم خاله... حیف نیست منو نبخشی؟",
  "از ساعت ۳ صب تا الان دارم جر می‌خورم بعد میگی نمی‌بخشم؟😔💔",
  "اصلاً من به این خوبی، پسر به این گلی، دلت میاد نبخشی؟🥺🍭",
  "حالا که اینجوری شد انقد برات می‌لوسم تا ببخشی! زشته ببخش منو، پس‌فردا حرف درمیارن‌ها، میگن دختر خوشگلا کینه‌ای‌ان، حالا از من گفتن بود😌"
];
```

## Copy note
The original user phrase “میلیثم” was interpreted as “می‌لوسم”. Confirm this before final publication.
