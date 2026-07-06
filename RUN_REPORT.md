# RUN REPORT — skills icons · القبلي data fidelity · question form

**Branch:** `feat/skills-icons-qabli-data-question-form`
**Date:** 2026-07-07
**DB:** MySQL `bispacen_skilledinfluencer` (live local DB — applied via targeted migration + re-run of specific seeders; **no `migrate:fresh`**).

---

## TASK 1 — Every skill gets an icon + color

**File:** `backend/database/seeders/AssessmentSkillsSeeder.php`

- Replaced `insertOrIgnore` with an idempotent upsert that also refreshes existing rows:
  `DB::table('skills')->upsert($rows, ['id'], ['icon', 'color'])` — only `icon`/`color` are updated for
  existing rows, so `created_at`/`updated_at` and the id gaps (6, 8, 10) are preserved.
- Assigned the exact icon/color mapping from the spec. Every icon key is a kebab-case key that already
  exists in `ICON_MAP` in `src/pages/admin/SkillsPage.tsx` (verified by grep — all 13 present:
  `search, wallet, lightbulb, compass, monitor, database, briefcase, message-circle, clock, heart,
  crown, handshake, globe`).

**Applied:** `php artisan db:seed --class=AssessmentSkillsSeeder`

**Verification**
- `Skill::whereNull('icon')->count()` → **0** ✅ (was 10 before).
- id → icon/color dump matches the spec table exactly for all 13 skills.

---

## TASK 2 — Assessment "القبلي" (id 1) matches the SQL dump

### 2a. Dump-vs-DB diff (no drift)

Parsed `backend/database/data/bispacen_future.sql` (old single-language schema) and compared to the live
DB for assessment 1. **Result: NO DRIFT.**

| Entity | Dump | Live DB | Mapping check |
|---|---|---|---|
| Categories (ids 1–4) | 4 | 4 | names match ✅ |
| Questions (ids 1,2,4–41; 3 skipped) | 40 | 40 | every id → `category_id`/`skill_id` matches; no missing/extra ✅ |
| Options (assessment-level, `category_id` null) | 10 | 10 | weight/type sets match (5 positive w5..1, 5 negative w1..5) ✅ |
| Recommendations | 26 | 26 | every id → `assessment_id`/`category_id`/`level_id` matches ✅ |

The dump's `type='negative'` (reverse-scored) question ids parsed programmatically = **`4, 10, 15, 17,
18, 22, 25, 35, 38, 41`** — exactly the 10 ids in the spec.

No seeders needed re-running to restore drift (counts/relationships were already faithful).

### 2b. Per-question scoring direction (`is_reverse`) — the real gap

**Migration:** `backend/database/migrations/2026_07_07_000001_add_is_reverse_to_questions_table.php`
adds `boolean('is_reverse')->default(false)` to `questions`. Applied with `php artisan migrate`
(single pending migration; live migration state untouched otherwise).

**Seeder:** `AssessmentQuestionsSeeder.php` now flags the 10 reverse ids
(`$reverseIds = [4,10,15,17,18,22,25,35,38,41]`, injected per row) and upserts only that column for
existing rows: `DB::table('questions')->upsert($rows, ['id'], ['is_reverse'])`. Existing insert data is
untouched.
Applied `php artisan db:seed --class=AssessmentQuestionsSeeder` →
`Question::where('is_reverse',true)->pluck('id')->sort()` = `4,10,15,17,18,22,25,35,38,41` (10 rows),
30 positive. ✅

**Model:** `app/Models/Question.php` — added `is_reverse` to `$fillable` and cast to `boolean`.

**Scoring — traced answer→score path first:**
- Real path: `AttemptController@answer` → `SaveAnswer::execute($attempt, $question, $option)`.
- Options for this assessment live at **assessment level** (`question_id = null`, `assessment_id = 1`).
- Two pre-existing bugs in `SaveAnswer`:
  1. `points_earned = $option->is_correct ? $question->points : 0` — but `is_correct` is **not** an
     `Option` field (Likert options carry `weight` + `type`), so it always evaluated to `0`.
  2. The ownership guard `$option->question_id !== $question->id` would **reject every
     assessment-level option** (they have `question_id = null`).
- **Fix (`app/Domain/Assessments/Actions/SaveAnswer.php`):**
  - Guard now accepts an option that belongs to the question **or** is a shared option inherited from
    the question's category / assessment (`question_id === null` && matching `assessment_id`/`category_id`).
  - `points_earned` = selected option's weight; for a reverse question the weight is inverted on the
    1..5 scale: `effective = 6 − weight`. Non-reverse questions are unchanged (points = weight).
  - `is_correct` is set to `false` (not applicable to Likert).

**Test:** `backend/tests/Feature/ReverseScoringTest.php` (2 tests, 4 assertions) — **PASS** ✅
- Reverse question: "دائما" (weight 5) → `points_earned = 1` (lowest); "إطلاقًا" (weight 1) → `5` (highest).
- Positive question: "دائما" → `5`; "إطلاقًا" → `1` (mapping unchanged).

The test runs on an isolated in-memory SQLite schema (see caveat below) and exercises `SaveAnswer`
directly.

### 2c. Question text — not translated

`questions.text_en` left as-is (mirrors Arabic). No English translation of question data.

---

## TASK 3 — Question form at `/admin/categories/:id/questions`

**Frontend:** `src/pages/admin/CategoryQuestionsPage.tsx`

- **3a. Removed the "المستوى (اختياري)" (level) field entirely** and all dead level code:
  `interface Level`, the `levels`/`setLevels` state, the `adminApi.levels.list()` call in `loadMeta`'s
  `Promise.all` (and its `lRes`/`lp`/`setLevels` handling), `level_id` from `FormState`/`emptyForm`/
  `openEdit`/`buildPayload`, and the "المستوى" table column (both `<TableHead>` and `<TableCell>`).
  Empty-state `colSpan` and `AdminShimmer cols` adjusted 7 → 6.
- **3b. Made "المهارة" required:** label `المهارة (اختياري)` → `المهارة`; removed the "بلا مهارة"
  (`none`) option + placeholder (placeholder is now "اختر مهارة"); `buildPayload` returns `null` with
  `toast.error('المهارة مطلوبة')` when no skill is chosen, and sends `skill_id: Number(form.skill_id)`.
  Added a `border-destructive` state on the select trigger for the field error.
- **3c. Translated the English label:** `Question text (English)` → `نص السؤال (إنجليزي)`.

**Backend:** `StoreQuestionRequest.php` and `UpdateQuestionRequest.php` — `skill_id` rule changed from
`nullable|exists:skills,id` → `required|exists:skills,id`. Only `update`/`store` go through these
requests (`duplicate` uses a separate action), and the form always sends `skill_id`, so existing rows
are unaffected.

---

## FINAL VERIFICATION

| Check | Result |
|---|---|
| Frontend `npm run build` (vite) | **✅ built in ~28s, exit 0** |
| `tsc -b` on my touched files (`CategoryQuestionsPage.tsx`, `SkillsPage.tsx`) | **✅ no errors** |
| `tsc -b` whole project | 33 **pre-existing** errors in untouched files (manager/teacher pages, `VerifyPhone` missing `@/utils/onboardingState`) — not introduced here; `vite build` still succeeds |
| New reverse-scoring test (`php artisan test tests/Feature/ReverseScoringTest.php`) | **✅ 2 passed / 4 assertions** |
| Data: skills with null icon | **0** |
| Data: assessment 1 → categories / questions / options / recommendations | **4 / 40 / 10 / 26** |
| Data: reverse question ids | **4,10,15,17,18,22,25,35,38,41** (10) |

---

## CAVEATS

1. **Full `php artisan test` is blocked by a pre-existing, environmental migration-ordering bug**
   (documented before this run): `group_posts` (`2026_05_28_006`) FK-references `categories`, which
   isn't created until `2026_06_01_000004`, so `RefreshDatabase`/`migrate:fresh` fails at setup for the
   whole Feature suite. This is unrelated to these changes. Reordering those migrations would desync the
   **live** DB's migration state (the run is explicitly constrained to avoid `migrate:fresh` / wiping
   data), so it was left untouched. The new reverse-scoring test therefore boots its own isolated
   in-memory SQLite schema instead of `RefreshDatabase` and passes cleanly under `php artisan test`.
2. **Likert take-flow is not fully wired end-to-end (frontend), outside this run's scope.** Options are
   assessment-level (`question_id = null`), but `TakeQuestionResource` returns `$question->options`
   (the per-question `hasMany`), which is empty for this assessment — so the take page currently renders
   no options. This run fixed the **scoring derivation** (`SaveAnswer` now accepts the shared
   assessment-level option and derives `points_earned` from its weight, respecting `is_reverse`) so
   reverse scoring is correct once an option reaches it; wiring the resource to surface the inherited
   options is a separate frontend task.
3. **Score normalization (pre-existing, not in scope):** `AssessmentScoringService` computes a
   category percentage as `earned / sum(question.points)`. With `points_earned` now carrying the option
   weight (1..5) while each `question.points` is 1, category percentages can exceed 100%. This
   pre-existing denominator mismatch was left as-is; the spec only required deriving `points_earned`
   from the weight (with reverse inversion), which is done and tested.
4. **Commit scope:** the repository was handed over with a large amount of unrelated uncommitted WIP
   (a `frontend/` → `src/` migration and new backend assessment-domain files, plus a modified tracked
   `.env`). To avoid committing secrets (`.env`) and unrelated churn, this branch's commit includes
   **only** the files changed for these three tasks plus this report.
