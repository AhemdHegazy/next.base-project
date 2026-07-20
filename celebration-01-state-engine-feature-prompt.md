# Claude Code Prompt — C1 · Celebration state engine (`celebration_level` gate + achievement context)

> Paste this whole document into Claude Code, running from the repo root
> (`D:\Projects\Devolopment\bis.socitiesskill`). **Run this first** of the celebration batch — C2/C3/C4
> all build on the context and the server gate it creates.
>
> Today the student's passport/badge celebration is gated by **localStorage** (`use-threshold-celebration.ts`,
> per user+journey high‑water mark) and only fires on the **journey page**. This replaces that with an
> **authoritative server gate** — a `celebration_level` (0/1/2) on the passport record (this is the
> `is_celebrated` field you described) — and a shared **achievement context** so every student surface
> (dashboard, journey, header, sidebar) reads one source of truth and celebrations fire **once**, on any
> device.
>
> Backend first (column + endpoints), then the React context, then verify. Match `CLAUDE.md`.

---

## Goal

- Add `celebration_level` to `passport_records`: **0** = nothing celebrated yet, **1** = passport
  celebration shown, **2** = badge (المؤثر المهاري) celebration shown. (This is the `is_celebrated` 0/1/2
  you asked for.)
- The student passport endpoint tells the client **what celebration is still owed** (`pending_celebration`)
  and carries the images the header/popups need.
- A new endpoint lets the client **acknowledge** a celebration (advance the level) so it never repeats.
- A single React **`AchievementProvider` / `useAchievement()`** wraps the student area and exposes
  passport/badge status + the pending celebration + `acknowledge()` + `refresh()`. Everything downstream
  (C2 celebrations, C3 header/themes, C4 pages) reads this — no re‑fetching per surface.

## Data that already exists (verified)

- `passport_records` (per student, `student_id` unique): `category_id, has_badge, total_score, uuid,
  pdf_path, badge_path, fields_json, passport_notified_at, badge_notified_at`. Model
  `App\Models\PassportRecord` (already casts `has_badge` bool). Passport issues via
  `App\Jobs\CheckPassportEligibility` — **dispatched on teacher approval**
  (`Teacher\SubmissionController@approve` → `CheckPassportEligibility::dispatch($sub->student_id)`), and
  after the last actionable non‑external step is approved. `has_badge=true` ⇒ earned the المؤثر المهاري.
- Student passport endpoint: `Api/Student/PassportController@show` → `GET /student/journey/passport` →
  `studentApi.passport.get()`. Returns `{ uuid, total_score, has_badge, issued_at, category, fields,
  pdf_url, badge_url, public_url }` (see `passportData()`).
- Design images (for the header/popup): `passport_designs.{cover_image_path, badge_image_path}` per
  `(active journey, category)`; model accessors `cover_image_url` / `badge_image_url`
  (`App\Models\PassportDesign`). Resolve the same way `PassportPdfService` does.
- Existing celebration plumbing to **supersede**: `src/hooks/use-threshold-celebration.ts` (localStorage
  gate), `src/components/journey/ThresholdCelebrationDialog.tsx`, wired in `src/pages/student/JourneyPage.tsx`.
  `src/lib/confetti.ts` (`fireRealistic`, `fireSchoolPride`), `src/lib/journey-thresholds.ts`
  (`motivationalMessage`, `nextThreshold`). Auth: `useAuth()` → `user.{id,name,role}`
  (`src/contexts/AuthContext.tsx`). Student routes live under `StudentRouteGuard` in `src/App.tsx`.

## Scope decisions (don't re‑ask)

- **`celebration_level` is a `tinyint unsigned default 0`.** It only ever **advances** (0→1→2), never
  regresses, and never exceeds what's earned (cap = 2 when `has_badge`, else 1). Keep it separate from
  `passport_notified_at` / `badge_notified_at`, which gate emails/notifications — different concern.
- **`pending_celebration` is computed server‑side** from `(has_badge, celebration_level)`:
  `'badge'` if `has_badge && celebration_level < 2`; else `'passport'` if a record exists &&
  `celebration_level < 1`; else `null`. The client fires exactly the pending tier, then acknowledges it.
- **The server gate replaces the localStorage high‑water gate.** `use-threshold-celebration.ts` stops
  being the trigger; the trigger is `pending_celebration` from the context. (Keep `journey-thresholds.ts`
  and `JourneyPointsBar` — they still drive the progress bar markers and the motivational line.)
- **One `AchievementProvider`** mounted once around the student area (in `App.tsx` inside
  `StudentRouteGuard`, or wrapping `StudentLayout`), so the header, dashboard, journey and pages share one
  fetch + one live status. Expose a `refresh()` for after assessment submit / focus, and `acknowledge()`
  for after a celebration is shown.
- Arabic + RTL; sonner; `CLAUDE.md`.

## BACKEND

### 1) Migration — `celebration_level`

`backend/database/migrations/2026_07_18_000010_add_celebration_level_to_passport_records_table.php`:

```php
Schema::table('passport_records', function (Blueprint $table) {
    $table->unsignedTinyInteger('celebration_level')->default(0)->after('has_badge');
});
```
`down()` drops it. Add `'celebration_level'` to `PassportRecord::$fillable` and cast it `'integer'`.

### 2) Passport endpoint — enrich `Api/Student/PassportController@show`

Extend `passportData()` (and keep back‑compat keys) to add:

```php
'has_passport'        => true,
'celebration_level'   => (int) $p->celebration_level,
'pending_celebration' => $this->pendingCelebration($p),   // 'passport' | 'badge' | null
'cover_image_url'     => $this->designImage($p, 'cover'), // for the header thumbnail
// badge_url already present
```

Helpers on the controller:

```php
private function pendingCelebration(PassportRecord $p): ?string
{
    if ($p->has_badge && $p->celebration_level < 2) return 'badge';
    if ($p->celebration_level < 1) return 'passport';   // a record existing ⇒ passport earned
    return null;
}

private function designImage(PassportRecord $p, string $which): ?string
{
    if (!$p->category_id) return null;
    $journey = \App\Models\Journey::where('is_active', true)->first();
    if (!$journey) return null;
    $design = \App\Models\PassportDesign::where('journey_id', $journey->id)
        ->where('category_id', $p->category_id)->first();
    return $which === 'cover' ? $design?->cover_image_url : $design?->badge_image_url;
}
```
(When no passport record exists, `show()` already returns `null` — the client treats that as "no passport,
no pending celebration".)

### 3) Acknowledge endpoint — advance the level

Route (student group, `backend/routes/api.php`, next to the other passport routes):

```php
Route::post('journey/passport/celebrate', [StudentPassportController::class, 'celebrate']);
```

`Api/Student/PassportController@celebrate(Request $request)`:

```php
$request->validate(['level' => 'required|integer|in:1,2']);
$p = PassportRecord::where('student_id', auth()->id())->firstOrFail();

$cap = $p->has_badge ? 2 : 1;                     // never celebrate an artifact not earned
$target = min((int) $request->level, $cap);
if ($target > $p->celebration_level) {
    $p->update(['celebration_level' => $target]);  // advance only
}
return $this->successResponse(['celebration_level' => $p->celebration_level]);
```

## FRONTEND

### 4) Service + types

- `src/services/studentApiService.ts` → `passport`: add
  `celebrate: async (level: 1 | 2) => wrap(await laravelPost('/student/journey/passport/celebrate', { level }))`.
- `src/types/passport.ts` → extend `StudentPassport` with `has_passport?: boolean;
  celebration_level?: number; pending_celebration?: 'passport' | 'badge' | null;
  cover_image_url?: string | null;`.

### 5) Achievement context — `src/contexts/AchievementContext.tsx`

```tsx
export interface AchievementStatus {
  loading: boolean;
  hasPassport: boolean;
  hasBadge: boolean;
  celebrationLevel: number;                 // 0 | 1 | 2  (the is_celebrated gate)
  pending: 'passport' | 'badge' | null;     // what to celebrate right now
  coverImageUrl: string | null;             // passport cover (header thumbnail)
  badgeUrl: string | null;                  // badge image (header + popup)
  pdfUrl: string | null;
  publicUrl: string | null;
  domain: string | null;                    // category name_ar
  totalScore: number | null;
  refresh: () => Promise<void>;
  acknowledge: (level: 1 | 2) => Promise<void>;  // POST celebrate + advance local state
}
```

- On mount fetch `studentApi.passport.get()`, map the payload (null ⇒ no passport). Store status.
- `refresh()` re‑fetches (call after assessment submit / on window focus / after the journey payload jumps).
- `acknowledge(level)`: optimistically bump `celebrationLevel` and clear `pending` for that tier, POST
  `studentApi.passport.celebrate(level)`, reconcile from the response. Must be **idempotent** (safe to call
  twice). After acknowledging `1`, if `hasBadge` is still true and level<2, `pending` becomes `'badge'`.
- Export `AchievementProvider` + `useAchievement()`. Guard `useAchievement` to throw if used outside the
  provider (like `useAuth`).

### 6) Mount the provider + retire the localStorage gate

- In `src/App.tsx`, wrap the **student** routes with `<AchievementProvider>` (inside `StudentRouteGuard`
  or around the student route group — it must cover the dashboard, journey, achievements and the layout so
  the header can read it). Do **not** mount it for admin/manager/teacher.
- In `src/pages/student/JourneyPage.tsx`: stop driving the celebration from `useThresholdCelebration`'s
  localStorage gate. Leave `motivationalMessage` + `JourneyPointsBar` as‑is. The actual celebration
  firing moves to C2 (it reads `useAchievement().pending`). For this prompt, just make the journey page
  compile without the old gate deciding when to celebrate (you can keep the hook import out, or leave the
  hook returning nothing that fires). Mark `use-threshold-celebration.ts` as superseded (a header comment)
  — C2 removes/rewrites it.

> Keep the change minimal here: this prompt establishes the **state**; C2 rewires the **visuals** onto it.

## Tests

Backend Pest — `backend/tests/Feature/Student/CelebrationGateTest.php`:
- A student with a `PassportRecord` (`has_badge=false`, `celebration_level=0`) → `GET
  /student/journey/passport` returns `pending_celebration='passport'`, `celebration_level=0`.
- `POST /student/journey/passport/celebrate {level:1}` sets it to 1; a repeat call keeps 1; the endpoint
  now returns `pending_celebration=null`.
- With `has_badge=true, celebration_level=1` → pending is `'badge'`; `celebrate {level:2}` → 2, pending null.
- `celebrate {level:2}` when `has_badge=false` caps at 1 (never celebrates an unearned badge).
- No record → `show` returns null; `celebrate` → 404.

Frontend: `npm run build` clean; ESLint clean.

## Definition of done

- [ ] `celebration_level` column + `pending_celebration` + `cover_image_url` on the passport payload;
      `celebrate` endpoint advances the level (only up, capped by earned). `php artisan test` green;
      `pint`/`analyze` clean.
- [ ] `AchievementProvider` mounted around the student area; `useAchievement()` returns live status +
      `pending` + `acknowledge` + `refresh`. Journey page compiles without the old localStorage gate driving
      celebrations. `npm run build` green.

## Constraints

1. `celebration_level` advances only (0→1→2), capped by what's earned; server is the source of truth (not
   localStorage) so celebrations fire once, cross‑device.
2. `pending_celebration` computed server‑side; the client fires the pending tier then `acknowledge()`s it.
3. One `AchievementProvider` for the whole student area; one fetch, shared status.
4. Don't touch `passport_notified_at` / `badge_notified_at` (notifications) or badge‑earning logic.
5. Arabic + RTL; sonner; `CLAUDE.md`.
