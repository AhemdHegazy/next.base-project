# Claude Code Prompt — C2 · Escalating celebrations (activity → passport → badge fireworks + popups)

> Paste this whole document into Claude Code, running from the repo root
> (`D:\Projects\Devolopment\bis.socitiesskill`). **Run after C1** (`celebration-01-state-engine`) — it
> reads `useAchievement()` and the server `celebration_level` gate C1 created.
>
> This makes the student *feel* their progress with a tiered celebration ladder, all using
> **canvas-confetti** (already a dependency, wrapped in `src/lib/confetti.ts`):
>
> | Trigger | Intensity | Extra |
> |---|---|---|
> | An activity is approved (or an auto step like an assessment finishes) | ✨ nice burst | toast |
> | Crossing **جواز المعرفة** (passport threshold) | 🎉 **big** | celebratory dialog + header/sidebar «passport» theme |
> | Earning **شارة المؤثر المهاري** | 🏆 **huge fireworks** | popup showing the **badge image** + «حسناً»; header/sidebar «badge» theme |
>
> The passport/badge celebrations fire **once**, gated by the server `celebration_level` (C1), on
> whichever surface the student lands on first (**dashboard or journey**). C3 does the header/sidebar
> theme visuals; this prompt triggers them via the context.

---

## Goal

1. **Extend `confetti.ts`** with a top‑tier `fireFireworks()` (long, intense) for the badge, keeping
   `fireRealistic` (activity) and `fireSchoolPride` (passport). All lazy‑loaded, all respecting
   `prefers-reduced-motion` (already handled in the module).
2. **Passport celebration** (`pending === 'passport'`): big confetti + a celebratory **dialog**
   («مبروك! حصلت على جواز المعرفة» + a تحميل الجواز button) → on close `acknowledge(1)`.
3. **Badge celebration** (`pending === 'badge'`): **huge fireworks** + a **popup that shows the badge
   image** (from `useAchievement().badgeUrl`) with a «حسناً» button → on close/حسناً `acknowledge(2)` so it
   never appears again. (This crossing also grants the passport; the copy names both.)
4. **Fires globally** for the student: mounted once in `StudentLayout`, so landing on **dashboard OR
   journey** triggers whatever's pending. C1's `celebration_level` guarantees once‑only, cross‑device.
5. **Activity‑level celebrations** (small): when a step is freshly **approved** (teacher approval) or an
   **auto step (assessment) is completed**, a nice burst — see C‑activity section.

## Data that already exists (verified)

- `useAchievement()` (from C1): `{ hasPassport, hasBadge, celebrationLevel, pending, coverImageUrl,
  badgeUrl, pdfUrl, domain, totalScore, refresh(), acknowledge(level) }`.
- `src/lib/confetti.ts`: `fireRealistic()` (one‑shot realistic burst), `fireSchoolPride()` (side cannons,
  returns a stop fn), a shared lazy `getConfetti()`, `prefersReducedMotion()` gate, `COLORS`.
- `src/components/journey/ThresholdCelebrationDialog.tsx` (existing passport/badge dialog + confetti +
  download) — **repurpose/replace** its trigger to the context instead of the localStorage hook.
- `src/components/ui/dialog.tsx` (shadcn Dialog, hardcodes `dir="rtl"` + its own close button).
- Approval path: `Teacher\SubmissionController@approve` dispatches `CheckPassportEligibility` and sends a
  `type:'activity'` notification «تم اعتماد نشاطك». Journey payload (`studentApi.journey()`) exposes each
  step's `submission.status` (`approved`/`submitted`/…) and `submission.approved_at`. Assessment completion:
  `Student\AttemptController` submit/results; results UI `src/pages/student/AssessmentResultsPage.tsx` and
  the in‑journey `JourneyAssessmentResultsDialog`.

## Scope decisions (don't re‑ask)

- **The passport/badge celebration trigger is `useAchievement().pending`**, gated by the server
  `celebration_level` — **not** localStorage. Remove/replace the localStorage high‑water logic in
  `use-threshold-celebration.ts` (C1 marked it superseded); if any other surface imported it, point them at
  the context.
- **One global celebration host** `src/components/student/CelebrationHost.tsx`, rendered once inside
  `StudentLayout` (so it covers every student page). It watches `pending` and shows the right dialog/popup.
- **Activity‑level celebrations use localStorage** (a "seen approved submission ids" set), because they're
  frequent, low‑stakes, and per‑device is fine. Only the passport/badge gate needs the DB.
- Never fire while `pending` is null. Never fire a tier whose artifact isn't earned. All bursts respect
  reduced motion.
- Arabic + RTL; sonner; `CLAUDE.md`.

## FRONTEND

### 1) `src/lib/confetti.ts` — add the badge fireworks

Add a top‑tier recipe (canvas‑confetti "fireworks"), returning a stop fn like `fireSchoolPride`:

```ts
const FIREWORKS_MS = 6000; // huge, but not an obstruction

/** canvas-confetti "fireworks" — random shells across the screen. The badge tier. */
export async function fireFireworks(): Promise<() => void> {
  if (prefersReducedMotion()) return () => {};
  const confetti = await getConfetti();
  const end = Date.now() + FIREWORKS_MS;
  let frame = 0, stopped = false;
  const rand = (min: number, max: number) => Math.random() * (max - min) + min;
  const tick = () => {
    if (stopped) return;
    const left = end - Date.now();
    if (left <= 0) return;
    const particleCount = 50 * (left / FIREWORKS_MS);
    void confetti({ startVelocity: 30, spread: 360, ticks: 60, particleCount,
      origin: { x: rand(0.1, 0.3), y: Math.random() - 0.2 }, colors: COLORS });
    void confetti({ startVelocity: 30, spread: 360, ticks: 60, particleCount,
      origin: { x: rand(0.7, 0.9), y: Math.random() - 0.2 }, colors: COLORS });
    frame = requestAnimationFrame(tick);
  };
  tick();
  return () => { stopped = true; cancelAnimationFrame(frame); };
}
```
(Use `Math.random()` only inside the browser burst — never in workflow scripts. Fine here.)

### 2) Passport celebration dialog

Rework `ThresholdCelebrationDialog.tsx` (or add `PassportCelebrationDialog.tsx`) to be **context‑driven**:
- Props `{ open, onClose }`. On open: `fireSchoolPride()` **and** `fireRealistic()` together (the "big"
  passport moment). Title «🎉 مبروك! حصلت على جواز المعرفة» + a line using `useAchievement().totalScore`
  / `domain`. A **تحميل الجواز** button → `pdfUrl` (fallback «ملف الـ PDF قيد الإصدار…» when null).
- On close → `onClose()` (the host calls `acknowledge(1)`). Stop any running confetti loop on unmount.

### 3) Badge celebration popup — shows the badge image

New `src/components/student/BadgeCelebrationDialog.tsx`, context‑driven:
- Props `{ open, onClose }`. On open: `fireFireworks()` (huge). Center the **badge image**
  (`useAchievement().badgeUrl`) large with a tasteful pop‑in (respect reduced motion), title
  «🏆 المؤثر المهاري!» + a line naming both artifacts («حصلت على جواز المعرفة وشارة المؤثر — أعلى وسام في
  الرحلة»). Buttons: **تحميل الشارة** (→ `badgeUrl`) and **حسناً** → `onClose()`.
- On close/حسناً the host calls `acknowledge(2)` so the popup never returns. Stop the fireworks loop on
  unmount.

### 4) Global host — `src/components/student/CelebrationHost.tsx`

```tsx
export function CelebrationHost() {
  const { pending, acknowledge } = useAchievement();
  // Render the passport dialog when pending==='passport', the badge popup when 'badge'.
  // open = pending === tier; onClose = () => acknowledge(tierLevel).
  // Guard against double-firing while acknowledge is in flight (a local "shown" ref).
}
```
- Mount `<CelebrationHost />` once inside `StudentLayout` (near the header, above `children`), so it fires
  on **any** student page the student lands on. Because `pending` is server‑gated, it fires once then goes
  null after `acknowledge`.
- **Badge takes precedence** when both are pending in one jump (crossing badge implies passport): show the
  badge popup, and `acknowledge(2)` (the server caps/advances correctly).

### 5) Refresh after the moment can happen

- After an **assessment submit** (in the attempt submit/results flow, e.g. `AssessmentResultsPage.tsx` or
  wherever the student lands post‑submit), call `useAchievement().refresh()` so a passport/badge issued by
  the just‑completed auto step surfaces its `pending` and the host fires immediately (not only on next login).
- Optionally `refresh()` on window `focus` and after the journey payload's `earned_points` jumps, so a
  facilitator approval that crossed a threshold celebrates as soon as the student is looking.

### 6) Activity‑level celebrations (the small tier)

New `src/hooks/use-activity-celebration.ts` (localStorage‑gated, per user):
- Given the journey payload's steps, collect ids of submissions with `status==='approved'`. Compare to a
  stored `Set` (`journey_celebrated_steps_<journeyId>_<userId>`). On **new** approvals (and not on first
  ever sighting — snapshot the first load like the old hook did), `fireRealistic()` once + a sonner
  «👏 تم اعتماد نشاطك! أحسنت» (or count: «اعتمدت N أنشطة»). Persist the updated set.
- Wire it in `JourneyPage.tsx` after the journey loads. This covers both "activity approved" and any step
  that flips to approved.
- **Auto steps (assessment):** on the assessment completion surface, `fireRealistic()` immediately on a
  successful submit (don't wait for the journey page). Then `refresh()` the achievement context (step 5).

> Keep the passport/badge (big/huge) celebrations and the activity (small) celebrations independent: the
> small one must not fire for the passport/badge steps themselves (exclude `type ∈ {passport,badge}` and
> the auto artifact steps) to avoid double‑celebrating a single moment.

## Tests

Frontend: `npm run build` clean; ESLint clean. Manual matrix:
- Cross passport threshold → big confetti + passport dialog once; reload → no repeat (server level=1).
- Cross badge threshold → fireworks + badge popup with the badge image; «حسناً» → gone; reload → no repeat
  (level=2).
- Land on **dashboard** first with a pending passport → it celebrates there (not only on journey).
- Approve a normal activity → small burst once; reload journey → no repeat. Finish an assessment → burst on
  the results screen.
- `prefers-reduced-motion` → dialogs/popup still show, confetti suppressed.

(If a small backend Pest touchpoint helps, assert the C1 `celebrate` endpoint is what flips the gate — but
the celebration visuals are frontend.)

## Definition of done

- [ ] `fireFireworks` added; passport dialog (big) + badge popup (huge, shows badge image) both
      context‑driven and gated once by `celebration_level`.
- [ ] `CelebrationHost` mounted in `StudentLayout` fires on dashboard **and** journey; badge precedence
      handled; `acknowledge` advances the server gate.
- [ ] Activity approvals + assessment completions fire the small burst (localStorage‑gated), never
      double‑celebrating the passport/badge moment.
- [ ] `npm run build` green; reduced motion respected.

## Constraints

1. Passport/badge celebrations gated by the server `celebration_level` via `useAchievement().pending` +
   `acknowledge()` — fire once, cross‑device, on dashboard or journey.
2. Three intensity tiers: activity (realistic) < passport (school‑pride + realistic) < badge (fireworks);
   the badge popup shows the badge image and, once dismissed, never returns.
3. Activity‑level bursts use localStorage; never double‑fire on the passport/badge steps.
4. All confetti lazy‑loaded and reduced‑motion‑safe (the module already gates this).
5. Reuse `confetti.ts` + the context; Arabic + RTL; sonner; `CLAUDE.md`.
