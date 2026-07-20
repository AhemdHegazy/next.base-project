# P0 Correctness Report — T00, T01, T02
### رحلة المؤثر المهاري

**Scope:** baseline capture, the legacy-compass read adapter, and lock-logic convergence.
**Explicitly not done:** Phase 1 map refinement, activity-renderer migration, any visual change.

---

## 1. Git state and baseline

### 1.1 Verified state before any change

| Fact | Value |
|---|---|
| Branch at capture | `feature/journey-images` |
| Commit | `13a378f1ec060ccda87692c74a021e0db04683b3` |
| Subject | `feat: update skills icons and data question form` (2026-07-20 14:15:23 +0300) |
| Working tree | **Clean** — the only entry was `?? docs/moather-mahary/INTERACTIVE-JOURNEY-IMPLEMENTATION-PLAN.md` |

> The environment's injected `gitStatus` snapshot claimed branch `feature/notifications-achievements`
> @ `f625529` with ~30 modified files. **It was stale.** Verified live with `git rev-parse` and
> `git status --porcelain`. No unexpected user changes were present.

**Nothing was reset, stashed, cleaned or discarded.** The two pre-existing stash entries on `master`
(`stash@{0}`, `stash@{1}`) are untouched. The untracked plan document was preserved through the
branch switch.

### 1.2 Branch and tag

```
git tag journey-backlog-baseline 13a378f      # created — did not exist, nothing overwritten
git checkout -b feature/journey-p0-correctness # created — did not exist
```

### 1.3 Corruption scan — clean

`AUTOMATION_LOG.md` warns of a historical "bridge write bug" that wrote NUL bytes into ~25 files.

| Check | Result |
|---|---|
| `grep -rlP '\x00' src/ backend/app/ backend/routes/ backend/database/` | **0 files** |
| Zero-length tracked files | 2, both legitimate: `backend/public/favicon.ico`, `backend/resources/views/vendor/l5-swagger/.gitkeep` |

Separately, `docs/الوصف الفني الانشطة (نماذج التحليل المهاري).csv` has all Arabic replaced by literal
`?` bytes. The corruption **predates the repository** (the initial docs commit `2981a9f` is identical
in its lossy form), so it is not recoverable from git and is documented in `docs/adr/002`. Nothing in
P0 depends on it.

### 1.4 Measured baselines

Captured on a clean tree at `13a378f`. **These supersede the numbers in earlier `AUTOMATION_LOG`
entries, which were stale.**

| Gate | Baseline | Note |
|---|---|---|
| `npx tsc -p tsconfig.app.json --noEmit` | **31 errors** in 18 files | Earlier logs said 32. **No errors in any journey/compass file.** |
| `npm run build` | **passes** (~25 s) | vite only; does **not** typecheck |
| `npm run lint` | **62 problems (27 errors, 35 warnings)** | newly baselined |
| `php artisan test` | **214 failed / 254 passed** | Earlier logs said 212/101 |
| `--filter=MoatherMaharyTest` | **1 failed / 15 passed** | ⚠️ **not green.** Pre-existing: `student only sees published supporting resources` |
| `tests/Feature/Student/KnowledgeMapStepTest.php` | **11 passed** | |
| `--filter=Compass` | **14 passed** | |
| `tests/Feature/Student/StudentJourneyTest.php` | **8 failed** | all 404 — `/api/` vs `apiPrefix: 'api/v1'` |
| `vendor/bin/pint` | **cannot run** | 4 fixers removed in Pint v2 still listed in `pint.json` |
| `composer analyze` | **cannot run** | duplicate `larastan/extension.neon` include |

The full typecheck error list was snapshotted to a scratch file so the "after" run could be diffed
line-by-line rather than only by count.

### 1.5 Database safety

**No destructive database operation was run at any point.** No `migrate:fresh`, `db:wipe`,
`migrate:refresh`, `migrate:reset`, or raw `DROP`. `--env=testing` was **not** used, because this
repository has no `.env.testing` and would fall back to `.env` — the development database. Test
suites run under `RefreshDatabase` against the configured test connection only, exactly as they
already did before this work.

**No migration was created.** P0 changes zero schema.

---

## 2. T15 decision — compass slide-09 shape

✅ **Approved: option (i).** Keep the currently shipped single-domain behaviour:

- the student selects exactly **one** skill domain;
- then selects **one** future path and **one** role under that domain;
- `chosen_category_id`, `chosen_path` and `chosen_role` are preserved unchanged;
- path and role are **not** collected independently for all four domains;
- the compass `content_json` schema does **not** change.

The four-card slide-09 look is a later, purely visual restyle in which the three unselected domains
are dimmed. Recorded in the plan at §5.4.

**No code was written for T15** — it is a decision, and the shipped behaviour already implements it.

---

## 3. T24 decision — admin-editable map anchors

⛔ **Deferred. Not implemented.**

Map anchors remain frontend configuration. When Phase 1 runs, they move from the `HOTSPOTS` /
`SHIP_STOPS` consts inside `JourneyWorldMap.tsx` into `src/components/journey/map/mapAnchors.ts`.

- **No `map_x` / `map_y` columns.**
- **No migrations for map anchors.**
- Rationale: the artwork is stable, so a config file is sufficient and avoids a schema change plus
  updates to three independent serialisers.

Revisit only if the artwork changes or facilitators need to reposition pins themselves. Recorded in
the plan at §8.3 and marked ⛔ in the task table.

---

## 4. The legacy compass problem

Compass submissions written before commit `f15afa9` used a different schema:

```jsonc
{
  "skills": [
    { "skill_id": 3, "skill_name_ar": "الإبداع والابتكار",
      "current_level_label": "متوسط", "action_plan": "…" }
  ],
  "chosen_category_id": 2,
  "top_category_id": 2
}
```

The current schema instead carries four separate Part-A collections plus a chosen path and role.
`CompassContentView` reads `top_performing_categories`, `skills_drawn_to`, `skills_actually_applied`
and `skills_with_impact` — **none of which exist in the old shape** — so every field rendered as
«—». A student's approved, graded work displayed as blank, to the student and to their facilitator.

Confirmed by reading the pre-`f15afa9` controller directly
(`git show f15afa9^:backend/app/Http/Controllers/Api/Student/StepController.php`), not inferred.

### Why an adapter and not a migration

1. **Non-destructive and reversible.** No write touches student answer data; deleting the class
   restores previous behaviour exactly.
2. **The shapes are not losslessly equivalent.** Three Part-A collections have no `skills_v1`
   counterpart. A migration would have to *invent* answers the student never gave. An adapter can
   mark them absent and let the UI say so.
3. **Database safety.** With no `.env.testing`, any data migration in this repo is high-consequence.

---

## 5. Adapter mapping table

`App\Domain\Journey\Compass\LegacyCompassAdapter::upcast()`

**Detection:** a row is legacy when it has a `skills` key **and none** of
`top_performing_categories`, `skills_drawn_to`, `skills_actually_applied`, `skills_with_impact`,
`chosen_path`, `chosen_role`. `chosen_category_id` and `top_category_id` are deliberately **not**
used as markers — they exist in both shapes. Emptiness is never the signal, so a current submission
with empty collections is correctly left alone.

| Current field | Source | Honest? |
|---|---|---|
| `skills_drawn_to` | legacy `skills[]` → `{id: skill_id, name: skill_name_ar}` | ✅ `skills_v1` recorded skills the student chose to plan against, each with a forward-looking `action_plan` — an intent to develop, which is what «المهارات التي تميل لها» asks. |
| `skills_actually_applied` | **`[]`** | ✅ Deliberately empty. `action_plan` was future intent, never evidence of application. |
| `skills_with_impact` | **`[]`** | ✅ Deliberately empty. The old form had no such field. |
| `top_performing_categories` | `top_category_id` (falls back to `chosen_category_id`), name resolved from `categories` | ⚠️ **Approximation.** `skills_v1` stored the student's *chosen* domain under both keys, not a measured ranking. Surfaced to the reader by the `_legacy` notice. Empty when the category cannot be resolved. |
| `chosen_category_id` | preserved verbatim | ✅ |
| `chosen_category_name` | DB lookup on `categories.name_ar` | ✅ A lookup, not an invention. `null` when unresolvable. |
| `chosen_path` | **`null`** | ✅ Never collected by the old form. |
| `chosen_role` | **`null`** | ✅ Never collected by the old form. |
| `top_category_id` | preserved verbatim | ✅ |
| `skills` | **preserved verbatim**, action plans and level labels intact | ✅ Nothing is dropped. |
| `_legacy` | `true` | metadata |
| `_legacy_schema` | `"skills_v1"` | metadata |
| `_type` | `"compass"` | normalises the read model |

Implementation detail: the return is `array_merge($content, [...derived])`, so **every** original key
survives — including any this adapter does not know about.

**Nothing is invented.** No impact skills, no path, no role, no assessment scores, and no category
name that cannot be resolved from the database.

---

## 6. Read points updated

`upcastFor($stepType, $content)` short-circuits unless the step type is `compass`, so other activity
types that legitimately use a `skills` key are never touched.

| # | Read point | File | How |
|---|---|---|---|
| 1 | Student step detail **and** submission endpoint | `Api/Student/StepController.php` | Inside the shared `submissionData()` transformer — one edit covers all **4** call sites (`show`, `submission`, `submit`, `save`) |
| 2 | Facilitator submission review | `Api/Teacher/SubmissionController.php` | In `show()`, alongside the existing `guided_reading` enrichment |
| 3 | Facilitator / admin progress tree | `Domain/Journey/Services/StudentJourneyProgress.php` | In `stepRow()`, alongside the same enrichment pattern |

**Verified not to need it:** `Api/Student/JourneyController.php`. Its `submissionSummary()` emits only
`id, status, grade_awarded, teacher_note_ar, attempt_id, approved_at, updated_at` — it never returns
compass `content_json`. Confirmed by reading the method rather than assuming.

A model accessor on `StepSubmission` was **rejected**: it would also fire on the read-modify-write
paths and risked persisting adapter output. Explicit call sites are safer.

### Save-path safety (plan requirement 12)

`CompassStep.buildPayload()` constructs its payload entirely from local `form` state and never
spreads `value` / `content_json`. Therefore `_legacy`, `_legacy_schema` and the preserved `skills`
array **cannot** round-trip into storage. When a facilitator revises a legacy submission, the student
re-saves a clean current-schema payload. Verified by reading `CompassStep.tsx:177-185`; no code
change was needed.

---

## 7. Confirmation that stored JSON was not mutated

Test: `reading through every adapted endpoint leaves the stored content_json untouched`.

It snapshots the raw column, exercises all three adapted read points (student step, student
submission, facilitator submission), re-reads the row, and asserts:

- `getRawOriginal('content_json')` is **byte-for-byte identical** before and after;
- the stored row still has `skills`;
- the stored row has **no** `_legacy` key.

The first version of this test failed for a reason worth recording: it compared Laravel's in-memory
JSON encoding against MySQL's normalised column storage — MySQL 8 reorders object keys and stores
Arabic unescaped. That was a **test defect, not a mutation**. Fixed by re-reading the "before"
snapshot from the database so both sides are MySQL's own serialisation.

---

## 8. Lock logic — before and after

### 8.1 Before

Two independent implementations of one rule:

- `StepLockResolver::isLocked()` — flattens the phase into an ordered sequence and checks whether the
  **immediate predecessor** is approved.
- `Student\JourneyController::index()` — an inline forward pass using `$prevStepApproved` and a
  `$stationLocked` flag.

### 8.2 The divergence — and a correction to the earlier audit

> ⚠️ A prior audit note claimed the inline pass "carries `$prevStepApproved` across phases via
> closure capture". **That claim was wrong.** `$prevStepApproved` is a fresh local declared at the top
> of the phase closure and is **not** in its `use` list, so it **does** reset per phase. Verified by
> reading the scoping directly. Both implementations reset per phase.

The real divergence was line 64:

```php
$stationLocked = !$prevStepApproved;                       // latched at station entry
$isLocked      = $stationLocked || !$prevStepApproved;     // OR'd into EVERY step of the station
```

Because `$stationLocked` was sticky for the whole station, once a station opened locked, **every**
step in it stayed locked — even after its own immediate predecessor was approved.
`StepLockResolver` disagreed and reported those steps open.

**This is reachable in production.** Three paths approve steps without consulting a lock:
`Teacher\AttendanceController::store()`, `Teacher\CommunityController::bulkApprove()`, and
`SyncAssessmentStepSubmission::applySync()`. Any out-of-order approval produced a map that showed a
step as open while the step endpoint refused it.

### 8.3 After

`StepLockResolver` gained a batch method; the inline pass is **deleted**.

```php
public function isLocked(Activity $step, int $studentId): bool          // unchanged signature
public function lockMapForPhase(JourneyPhase $phase, Collection $submissions): array   // new
private function lockMapForSequence(array $orderedIds, Collection $submissions): array // THE rule
```

Both public entry points delegate to `lockMapForSequence()`, so the rule exists in exactly one place
and cannot drift. `lockMapForPhase()` lets `JourneyController::index()` reuse the submissions it has
already loaded — no N+1.

`JourneyController::index()` now reads:

```php
$lockMap = $lockResolver->lockMapForPhase($phase, $submissions);
// … $lockMap[$step->id] ?? false
```

Station locking is now derived rather than independent: **a station is locked exactly when its first
step is locked**, and an empty station is never locked. That preserves the previously shipped
meaning of `station.is_locked` without being a second gate.

---

## 9. Single source of truth — the adopted rule

Documented in the `StepLockResolver` class docblock and reproduced here:

> Progression **resets at each phase**. Within a phase, steps unlock strictly one after another in
> phase order — stations by `order` → their **active** steps by `order` → the phase's station-less
> activities by `order`. A step is unlocked exactly when its **immediate predecessor** in that
> sequence is `approved`. The first step of every non-external phase is always unlocked, and
> **external phases are never gated**. A step outside the active sequence (e.g. `is_active = false`)
> is not gated.

Chosen per the instruction to treat existing `StepLockResolver` behaviour as authoritative absent
contrary tests or shipped documentation. No contrary evidence was found: no existing test asserted
the sticky-station behaviour, and `docs/journey/02-progression-rules.md` describes sequential
unlocking without a station-level gate.

**Preserved unchanged:** ordering within phases and stations, `is_primary` behaviour, approval
prerequisites, assessment synchronisation, external-phase behaviour, and all progress and grade
calculations. `formatStep()` and the progress block were not touched.

**No third implementation was added.**

---

## 10. Test commands and results

### New suites

```bash
cd backend
php artisan test tests/Feature/Student/LegacyCompassAdapterTest.php   # 15 passed (46 assertions)
php artisan test tests/Feature/Student/StepLockParityTest.php         # 14 passed (50 assertions)
```

**T01 — `LegacyCompassAdapterTest` (15):** null passthrough · modern shape returned unchanged ·
modern-with-empty-collections not misdetected · legacy detected and stamped · every original value
preserved · `skills` → `skills_drawn_to` · no invented impact/path/role · category name resolved from
DB · unresolvable category left empty · non-compass type never upcast · student step endpoint ·
student submission endpoint · facilitator endpoint (with grade and note still displaying) · modern
content carries no legacy marker · **stored `content_json` byte-identical after all three reads**.

**T02 — `StepLockParityTest` (14):** first step open · second waits for approval · submitted-not-
approved does not unlock · progression across a station boundary · phase activities follow stations ·
**progression resets per phase** · external phase never gated · **out-of-order approval unlocks only
the next step** (the regression guard) · inactive step not gated · **three full map↔resolver parity
sweeps** over all 7 steps (nothing approved / partway / after out-of-order) · map lock equals what
the step endpoint enforces · station locked exactly when its first step is.

### Final verification vs baseline

| Gate | Baseline | After | Delta |
|---|---|---|---|
| `npx tsc -p tsconfig.app.json --noEmit` | 31 errors | **31 errors** | **0** — full error list diffs **byte-identical** |
| `npm run build` | passes | **passes** | — |
| `npm run lint` | 62 (27E / 35W) | **62 (27E / 35W)** | **0** |
| `php artisan test` (full) | 214F / 254P | **214F / 283P** | **0 new failures, +29 passes** |
| `--filter=Compass` | 14 passed | **29 passed** | +15 (new suite joins the filter) |
| `KnowledgeMapStepTest` | 11 passed | **11 passed** | — |
| `--filter=MoatherMaharyTest` | 1F / 15P | **1F / 15P** | — |

The +29 is exactly 15 + 14 — the two new suites. The failure count is unchanged at 214.

---

## 11. Pre-existing failures (not touched)

| Failure class | Count | Cause |
|---|---|---|
| `/api/...` returning 404 | ~74 | `bootstrap/app.php` sets `apiPrefix: 'api/v1'`; these tests call the bare `/api/` prefix. Includes all 8 in `StudentJourneyTest`. |
| `App\Models\Provider` missing | 41 | Tests reference a model that does not exist |
| `student only sees published supporting resources` | 1 | In `MoatherMaharyTest`; unrelated to journey |
| Remainder | ~98 | Assorted pre-existing |
| **Total** | **214** | unchanged before and after |

Per instruction, **none** of these were fixed. New tests were written against `/api/v1/...` so they
do not join this class.

---

## 12. New failures introduced

**None.** Failure count is 214 before and 214 after; the typecheck error list diffs byte-identical;
lint is unchanged at 62.

---

## 13. Remaining risks

| Risk | Severity | Note |
|---|---|---|
| **Nothing was rendered in a browser** | **Medium** | The `_legacy` notice, the «غير مسجّل في النموذج السابق» labels and the RTL layout of the new banner are **unseen**. Backend behaviour is test-covered; the UI is not. Verify before merge. |
| **`top_performing_categories` is an approximation** | Medium | Mapped from `top_category_id`, which in `skills_v1` was the student's *chosen* domain, not a measured ranking. Mitigated by the `_legacy` notice, but a facilitator could still read it as a measurement. Worth a product call. |
| **No real legacy row was tested against production data** | Medium | Tests construct the legacy shape from the pre-`f15afa9` controller source. If any production row deviates (partial writes, drafts), it should still adapt — `skills` is the only required key — but this is unverified against real data. Query production for `compass` rows lacking `top_performing_categories` before merge. |
| Out-of-order approvals remain possible | Low | T02 makes locking *consistent*, but does not stop `AttendanceController`, `bulkApprove` or assessment sync approving without a lock check. Behaviour is now well-defined; whether it is *desired* is a separate product question. |
| `lockMapForPhase` re-loads phase relations | Low | `phaseStepSequence()` calls `$phase->load()` with explicit constraints, costing ~2 queries per phase (~4 total). Chosen for correctness over micro-optimisation — the sequence is authoritative regardless of how the caller loaded relations. |
| `CheckPassportEligibility` still single-dispatch | Low | Out of P0 scope; recorded in the plan at §9.4. |

---

## 14. Exact files changed

### Added (3)

| File | Purpose |
|---|---|
| `backend/app/Domain/Journey/Compass/LegacyCompassAdapter.php` | The read-time upcaster |
| `backend/tests/Feature/Student/LegacyCompassAdapterTest.php` | 15 tests |
| `backend/tests/Feature/Student/StepLockParityTest.php` | 14 tests |

### Modified (5)

| File | Change |
|---|---|
| `backend/app/Domain/Journey/Services/StepLockResolver.php` | Added `lockMapForPhase()` + private `lockMapForSequence()`; `isLocked()` delegates to the same pass; rule documented in the class docblock |
| `backend/app/Http/Controllers/Api/Student/JourneyController.php` | **Deleted** the inline lock pass; uses `lockMapForPhase()`; station lock derived from its first step |
| `backend/app/Http/Controllers/Api/Student/StepController.php` | Adapter applied in the shared `submissionData()` transformer |
| `backend/app/Http/Controllers/Api/Teacher/SubmissionController.php` | Adapter applied in `show()` |
| `backend/app/Domain/Journey/Services/StudentJourneyProgress.php` | Adapter applied in `stepRow()` |

### Frontend modified (1)

| File | Change |
|---|---|
| `src/components/journey/steps/CompassContentView.tsx` | `_legacy` / `_legacy_schema` on `CompassContent`; `<Empty legacy>` renders «غير مسجّل في النموذج السابق»; `role="note"` legacy banner; the three future-path cells no longer hard-code `'—'` |

### Documentation (3)

| File | Change |
|---|---|
| `docs/moather-mahary/INTERACTIVE-JOURNEY-IMPLEMENTATION-PLAN.md` | Status block; T15 approved; T24 deferred; measured baselines replacing stale figures; task table marked |
| `docs/moather-mahary/P0-CORRECTNESS-REPORT.md` | This report |
| `AUTOMATION_LOG.md` | Dated baseline + delivery section |

### Not changed

No migrations. No schema. No routes. No `content_json` keys for new submissions. No progress or grade
calculation. `CompassStep.tsx` untouched (verified safe as-is).

---

## 15. Recommended next task

**T03 — extract map anchors to `src/components/journey/map/mapAnchors.ts`.**

Lowest-risk Phase 1 task, no behaviour change, and it is the prerequisite for T04–T08. Per the T24
decision the anchors stay in that file permanently, so this extraction is the final home rather than
a stepping stone.

Immediately after, **T04 — visually verify every hotspot in a browser at 375 / 768 / 1440 px.** The
coordinates have never been rendered and were eyeballed; this is the highest-value unverified item in
the whole backlog.

Before merging P0 itself, two browser checks are worth doing: the legacy compass notice renders
correctly in RTL, and a real legacy row from the development database adapts as expected.
