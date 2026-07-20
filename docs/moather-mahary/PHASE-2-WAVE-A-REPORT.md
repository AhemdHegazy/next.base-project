# Phase 2 — Wave A (T11): the six display-only activity types

**Scope:** move `attendance`, `passport`, `badge`, `progress_report`,
`nominations_view` and `final_report` onto the unified `ActivityRenderer`
contract, preserving their behaviour exactly. No editable type was touched.
Wave B was not started.

---

## 1. Git branch and starting commit

| | |
|---|---|
| Branch created | `feature/journey-registry-wave-a` |
| Created from | `feature/journey-phase1-map-states` @ `13a378f1ec060ccda87692c74a021e0db04683b3` |
| Starting tree | T00–T07 carried across uncommitted and intact — nothing stashed, reset or cleaned |
| Migrations, schema, route or `content_json` changes | **none** |

Backend changes are confined to one file, `ActivityConfig.php` (+22 lines), plus a
new test. `StepLockResolver`, progress calculation and every route are untouched.

---

## 2. Types migrated

| Type | Component | Reads from | Own API call |
|---|---|---|---|
| `attendance` | `AttendanceStep` | `status` only | — |
| `passport` | `PassportStep` | `config.document_kind`, `status` | `GET /student/journey/passport` when approved |
| `badge` | `PassportStep` | `config.document_kind`, `status` | — |
| `progress_report` | `ProgressReportStep` | nothing | `GET /student/journey/progress-report` |
| `nominations_view` | `NominationsStep` | nothing | `GET /student/journey/nominations` |
| `final_report` | `FinalReportStep` | nothing | `GET /student/journey/final-report` |

**Display-only is not data-free.** Four of the six own an endpoint and fetch on
mount. Those calls stayed exactly where they were — none was moved into
`ActivityRenderer`, and none was replaced by data already on the page (notably
`progress_report` still uses its own endpoint rather than `JourneyData.progress`,
which carries journey totals, not the per-activity rows this report renders).

---

## 3. Registry entries added

Six entries in [activityRegistry.ts](../../src/components/journey/activityRegistry.ts).
`passport` and `badge` share one component — see §5.

The hand-kept `MIGRATED_ACTIVITY_TYPES` set in `StepViewPage` was **removed**
rather than extended. Being in the registry now *is* being migrated:

```ts
export function isMigratedActivityType(type: string): boolean {
  return resolveActivity(type) !== null;
}
```

That is one fewer place to forget, not a new one. **T18 deletes this function
along with the legacy `StepComponent` switch**: once every type is registered the
branch in `StepViewPage` has a single arm and `ActivityRenderer` can render
unconditionally.

---

## 4. `emptyValue` per type

All six use the same function:

```ts
export type DisplayOnlyValue = Record<string, never>;
const emptyDisplayOnly = (): DisplayOnlyValue => ({});
```

`{}` is not a lazy generic default here — it is the correct shape. `StepController`
rejects both `save` and `submit` for all six types (a 422 on each, asserted by a
test), so their submissions never carry a `content_json` and there is no answer to
model. A fresh object is returned per call so no two activities can share or
mutate one, and the type is `Record<string, never>` so a future writer cannot put
a field in it without changing the type first.

---

## 5. Component adaptation strategy

**Adapted in place; no adapter components were added.** Three of the five
components (`ProgressReportStep`, `NominationsStep`, `FinalReportStep`) already
ignored both legacy props — the change is the props type and nothing else, so an
adapter would have been a file that did nothing. The other two are small and read
one prop each. Every render path, string, loading state, empty state, link and
download is byte-identical apart from the four changes below.

| Component | Change |
|---|---|
| `AttendanceStep` | `submission.status` → `status`. **Its own grade line was removed** — see below |
| `PassportStep` | `step.type` → `config.document_kind`; `submission.status` → `status`; `TYPE_LABELS` narrowed to the two documents it can actually receive |
| `ProgressReportStep`, `NominationsStep`, `FinalReportStep` | props type only |

### passport vs badge

`PassportStep` used to branch on `step.type`. Under the unified contract a
component is not handed its own type, so the distinction moves into normalised
config as an explicit discriminator:

```php
'passport' => ['document_kind' => 'passport'],
'badge'    => ['document_kind' => 'badge'],
```

It is derived from the activity type on the server and is **not** read out of
admin-authored `config_json` — a test asserts that `config_json` claiming
`document_kind: passport` on a badge activity is ignored. The component never
inspects a route, a URL or a type. The Arabic titles stayed in the component,
keyed by the discriminator, so no display copy moved into the backend.

`TYPE_LABELS` also held entries for `progress_report`, `nominations_view` and
`final_report`. Those were unreachable — the legacy switch sent those types to
their own components — so they were dropped with the rename to `DOCUMENT_LABELS`.

### The one deliberate behaviour change

`AttendanceStep` printed `درجتك: N نقطة` when approved. `ActivityRenderer` owns
the approved grade card and renders it directly below, so the student saw the
grade twice. The component's copy was removed: rule 6 of this task forbids
duplicating the grade card, and the renderer's version is strictly better (it
shows `N / upper`). Verified in the browser — `درجتك` now appears exactly once on
an approved attendance step.

---

## 6. Legacy switch cases removed

Six, in [StepViewPage.tsx](../../src/pages/student/StepViewPage.tsx):

```
case 'attendance'        → AttendanceStep
case 'passport' / 'badge' → PassportStep
case 'progress_report'   → ProgressReportStep
case 'nominations_view'  → NominationsStep
case 'final_report'      → FinalReportStep
```

and their five imports. No case outside Wave A was touched. The `default` arm —
`نوع نشاط غير معروف` — remains, and `Unsupported` remains `ActivityRenderer`'s
fallback for a registered-but-unknown type.

---

## 7. API calls preserved

| Endpoint | Called by | Status |
|---|---|---|
| `GET /student/journey/passport` | `PassportStep`, only when `document_kind === 'passport'` **and** approved | unchanged, same guard |
| `GET /student/journey/progress-report` | `ProgressReportStep` on mount | unchanged |
| `GET /student/journey/nominations` | `NominationsStep` on mount | unchanged |
| `GET /student/journey/final-report` | `FinalReportStep` on mount | unchanged |

Confirmed by recording every `/api/v1/` request the page made in each scenario:
the badge step issues **no** passport call, and no Wave A step issues a `save` or
`submit`. No endpoint was added, removed or moved into `ActivityRenderer`.

Preserved with them: the PDF preview `<iframe>`, the download link (real UUID,
`target="_blank" rel="noopener noreferrer"`), the copy-link button, the public
`/passport/{uuid}` link, the final report's «عرض الجواز» link, every loading
state, every empty state and every Arabic string.

---

## 8. `ActivityConfig` changes

One `match` arm added per type, all additive:

```php
'passport' => ['document_kind' => 'passport'],
'badge'    => ['document_kind' => 'badge'],
'progress_report', 'nominations_view', 'final_report' => [],
```

`attendance` already had a branch and was left alone. The three reports normalise
to `[]` — a guaranteed object rather than whatever raw JSON an admin left in the
row. Nothing reads their config today.

**No response schema changed.** `activity` was already returned for every type by
`StepController@show`; only the contents of `activity.config` for these six are
new. The legacy `step` key — including `step.config_json` — still ships exactly as
before, asserted by a test. The duplicated-config cleanup belongs to T18.

---

## 9. Browser routes tested

Real application, real API, student 4, at `/journey/stations/2/steps/26`.

**Only `attendance` activities exist in the development database** — there is no
`passport`, `badge`, `progress_report`, `nominations_view` or `final_report` row
anywhere in it (verified: `Activity::whereIn('type', …)->count() === 0`). Rather
than create rows to manufacture states, the *activity* was synthesized by
rewriting the `/steps/26` response in the browser: `step.type`, `activity.type`
and `activity.config` only. **Everything downstream is real** — the passport,
progress-report, nominations and final-report endpoints are the live ones, hit by
the real components, returning student 4's real data (a genuinely issued passport,
`cf9e2f55…`, and a cohort with genuinely zero nominations).

| Type | Scenario | Result |
|---|---|---|
| attendance | approved | «✓ تم تسجيل حضورك», one grade card |
| attendance | pending | «سيقوم الميسر بتسجيل حضورك…», no grade card |
| passport | issued | real passport card, PDF preview, download / copy / public link |
| passport | not eligible | «سيتم إصدار جوازك تلقائياً عند اكتمال الرحلة» |
| badge | issued | «شارة التحفيز» + «تم الإصدار»; **no passport fetch** |
| badge | not eligible | «سيتم الإصدار تلقائياً عند اكتمال الأنشطة» |
| progress_report | data | summary, per-activity breakdown, domain scores |
| progress_report | empty | «لا توجد بيانات» — see §15.1 |
| nominations_view | empty (real) | «لا توجد خرائط مرشحة للتميز بعد» |
| nominations_view | populated | the nominated map renders with author and domain |
| final_report | data | totals, stats, passport summary, «عرض الجواز» |
| final_report | unavailable | «لا توجد بيانات» |

### Proof that ActivityRenderer is actually used

Two controls, not an assumption:

* **`activity` removed from the response** → the page falls to the legacy switch,
  whose Wave A cases are gone, and shows «نوع نشاط غير معروف». So the normal path
  is not the legacy one.
* **`activity.locked = true`** → «هذا النشاط مقفل — أكمل الأنشطة السابقة لفتحه»,
  a gate only `ActivityRenderer` renders. So the normal path *is* the renderer.

### Per-render checks, all viewports and scenarios

| Check | Result |
|---|---|
| Duplicate approved card | never — exactly 1 when approved, 0 otherwise |
| Duplicate submitted banner | never — 0 (these types are never `submitted`) |
| Duplicate grade card | never — `درجتك` once on approved attendance/passport/badge |
| Save / submit control | none, in any scenario |
| RTL | `dir="rtl"` on the content container in all 28 captures |
| Horizontal overflow | none at either viewport |

The status pill in the page header (`معتمدة`) is `StepViewPage`'s own chrome, not
a second copy of the renderer's approved card — that arrangement predates Wave A
and is unchanged.

### Keyboard

The step body's actionable controls were focused directly (a blind Tab walk only
reaches the layout nav):

| Control | Focusable | Visible ring |
|---|---|---|
| «تحميل جواز المعرفة (PDF)» | ✅ | ✅ |
| «نسخ الرابط» | ✅ | ✅ |
| «عرض عام» | ✅ | ✅ |
| «عرض الجواز» (final report) | ✅ | ✅ |

---

## 10. Viewports tested

| Viewport | Status |
|---|---|
| 1366 × 768 (desktop) | ✅ 14 scenarios |
| 390 × 844 (mobile) | ✅ 14 scenarios |

28 captures, `deviceScaleFactor: 2`, `locale: ar-SA`. Screenshots live in the
session scratchpad and are not committed. Auth was a real Sanctum token for
student 4, **revoked after the run** (`wave-a-check`, 0 remaining).

---

## 11. Passive-render mutation check

**No Wave A render creates or mutates anything.** Checked three ways:

1. **Backend test** — three GETs of every Wave A step leave exactly one
   `StepSubmission` row, still `not_started`, `content_json` null,
   `grade_awarded` null. A separate test asserts that viewing the passport and
   badge steps issues **no** `PassportRecord`.
2. **Database, before and after the whole browser run** — student 4 still has 11
   submissions, step 26 still `approved` / grade 5 / `content_json` null, still
   exactly 1 passport, and still 0 activities of the five synthesized types.
3. **Request log** — no `save`, `submit` or any other non-GET request was issued
   by any Wave A scenario.

**Pre-existing, documented, not introduced here:** `StepController@show` opens a
`not_started` submission row via `firstOrCreate` the first time *any* step is
viewed. That predates this work, applies to every activity type, and is
idempotent — repeat views create nothing further. Wave A neither added nor
removed it; changing it would be a backend behaviour change, which this task
excludes.

---

## 12. Tests added

### Frontend — `src/components/journey/activityRegistry.test.tsx`, 18 tests

Rendering assertions use `renderToStaticMarkup` from `react-dom/server`, already a
dependency. It runs the component body but not its effects — exactly "during
render", and it keeps the four fetch effects from firing in a unit test. **No DOM
testing stack was installed.**

| Required | Covered by |
|---|---|
| every Wave A type resolves from the registry | 1 test over all six, plus one asserting passport and badge share a component |
| every Wave A `emptyValue` is stable | 4 tests — deep equality across calls and configs, `{}` shape, a fresh object per call, config untouched |
| display-only types do not call `onSave` during render | 1 test rendering all six across all four statuses with a spy; plus one asserting no save/submit control in the markup |
| passport and badge resolve to the correct presentation | 4 tests — title from config, pending vs issued for each, and no cross-contamination |
| unsupported types resolve to null | 2 tests, including the empty string |
| migrated-type routing sends Wave A through ActivityRenderer | 2 tests over all six, plus `knowledge_map` |
| non-Wave-A types still use the legacy path | 1 test over all ten untouched types |
| no registry entry mutates its config or value | frozen config passed to every `emptyValue`; mutation of one result cannot reach another |

### Backend — `backend/tests/Feature/Student/WaveAActivityContractTest.php`, 11 tests

Normalised config per type (including that `document_kind` cannot be forged
through `config_json`); `show()` returns the unified contract for all six with the
right config, grade and lock; `show()` still returns the legacy `step` key;
repeat views create nothing; viewing passport/badge issues no passport; `save`
and `submit` still 422 for every Wave A type.

---

## 13. Gate baseline diff

| Gate | Baseline | After Wave A | Delta |
|---|---|---|---|
| `npx tsc -p tsconfig.app.json --noEmit` | 31 errors | **31 errors** | **0** — none in changed files |
| `npm run lint` | 62 problems (27 errors, 35 warnings) | **62 problems (27 errors, 35 warnings)** | **0** |
| `npm run build` | passes | **passes** (14.9 s) | — |
| `npm run test` | 66 passing | **84 passing** | +18, all 66 still green |
| `php artisan test --filter=WaveAActivityContractTest` | *(new)* | **11 passed**, 130 assertions | +11 |

`php artisan test` is safe to run here: `phpunit.xml` pins `DB_DATABASE` to
`baseproject_test`, a separate database from the dev `bispacen_skilledinfluencer`.
`--env=testing` was **not** used — there is no `.env.testing`, so it would fall
back to `.env` and hit the dev database.

---

## 14. Pre-existing failures

`php artisan test tests/Feature/Student` → **8 failed, 85 passed**. All 8 are in
`StudentJourneyTest` and all 8 call `/api/student/…` while the application serves
`/api/v1/student/…` — stale tests returning 404, unrelated to Wave A and untouched
by it.

`php artisan test --filter=MoatherMaharyTest` → **1 failed, 15 passed**. The
failure is `student only sees published supporting resources`, which exercises
`/student/supporting-resources`; `SupportingResourceController` is modified in the
working tree from work predating this session and is not in the Wave A diff.

Both counts match the recorded baseline. **No unrelated failure was fixed and none
was introduced.**

---

## 15. Unresolved issues

1. **`ProgressReportStep` shows an error toast on a null payload.** If the
   endpoint returns `data: null` the component does `'steps' in d` on null, throws,
   and lands in `.catch` — so the student sees «فشل تحميل تقرير التقدم» *and* then
   «لا توجد بيانات». `FinalReportStep` guards this with `if (!d) return`;
   `ProgressReportStep` does not. Pre-existing and byte-identical to before this
   wave; fixing it would be a behaviour change outside Wave A's remit.
2. **Five of six types have no row in the development database.** Their browser
   verification used a synthesized activity (§9). The components, registry,
   renderer, config contract and every downstream endpoint were exercised for
   real, but no one has yet seen these steps reached from a real journey, because
   no journey contains them. Worth seeding before Wave B.
3. **No DOM-level test.** `renderToStaticMarkup` proves what renders and that
   `onSave` is untouched, but it does not run effects, so the four fetches and
   their loading/empty transitions are covered only by the browser run.
4. **`activity.config` and `step.config_json` are both on the wire** for these
   types — deliberate, so nothing that still reads the legacy key breaks. T18
   removes the duplication.
5. **A benign warning in the frontend test output**: importing the components
   pulls in `authService`, which reads `sessionStorage` at module load and logs
   «Failed to restore token from storage» under Node. Caught by the service's own
   guard; no test is affected.

---

## 16. Exact files changed

| File | Status | Lines |
|---|---|---|
| [src/components/journey/activityRegistry.ts](../../src/components/journey/activityRegistry.ts) | modified | +62 |
| [src/components/journey/steps/AttendanceStep.tsx](../../src/components/journey/steps/AttendanceStep.tsx) | modified | rewritten (33 → 31) |
| [src/components/journey/steps/PassportStep.tsx](../../src/components/journey/steps/PassportStep.tsx) | modified | props + discriminator |
| [src/components/journey/steps/ProgressReportStep.tsx](../../src/components/journey/steps/ProgressReportStep.tsx) | modified | props only |
| [src/components/journey/steps/NominationsStep.tsx](../../src/components/journey/steps/NominationsStep.tsx) | modified | props only |
| [src/components/journey/steps/FinalReportStep.tsx](../../src/components/journey/steps/FinalReportStep.tsx) | modified | props only |
| [src/pages/student/StepViewPage.tsx](../../src/pages/student/StepViewPage.tsx) | modified | −6 cases, −5 imports, −1 set |
| [src/components/journey/activityRegistry.test.tsx](../../src/components/journey/activityRegistry.test.tsx) | **new** | 18 tests |
| [backend/app/Domain/Journey/ActivityConfig.php](../../backend/app/Domain/Journey/ActivityConfig.php) | modified | +22 |
| [backend/tests/Feature/Student/WaveAActivityContractTest.php](../../backend/tests/Feature/Student/WaveAActivityContractTest.php) | **new** | 11 tests |
| [docs/moather-mahary/PHASE-2-WAVE-A-REPORT.md](./PHASE-2-WAVE-A-REPORT.md) | **new** | this file |

`ActivityRenderer.tsx` was **not** changed — it already owned the lock gate, the
submitted banner, the approved grade card and the unsupported fallback, and it
still does.

---

## 17. Not implemented

Wave B and beyond were not started: no editable type was touched, and
`reflection`, `reflection_ambassador`, `reflection_space`, `guided_reading`,
`community_forum`, `compass`, `skill_plan`, `assessment*` and `knowledge_map` are
exactly as they were. No map component, backend lock, progress calculation,
route, migration, schema or `content_json` schema was changed.
