# Migration Prompt — Move the "الخطط المهارية" (Skill Plans) feature into the new site as a `skill_plan` journey activity

> **How to use this file (for the human):** Open **both** projects in the same Cursor workspace, then paste the whole document below (from "You are migrating a feature…" onward) into the Claude/Cursor chat. You can run it top‑to‑bottom in one go, or paste one **Phase** at a time (recommended for review). Each phase ends with an acceptance checklist. Do **not** skip Phase 0.

---

You are migrating a feature between two projects that are both open in this workspace.

- **SOURCE (read‑only, do not modify):** `bis.futureskills/` — a **Laravel 10 Blade monolith** that contains the original "الخطط المهارية" (Skill Development Plans) feature.
- **TARGET (all changes go here):** `bis.socitiesskill/` — a monorepo with a **Laravel 12 API** in `bis.socitiesskill/backend/` and a **React + TypeScript + Vite** frontend in `bis.socitiesskill/src/`.

## Mission

Re‑implement the Skill Plans feature inside the TARGET as a **journey activity of type `skill_plan`**. In the target, a learning *journey* is made of *phases → stations → activities (steps)*. A `skill_plan` activity is a step that a student completes **after an assessment**: it reads the results of the assessment that came before it in the journey and lets the student build a personal development plan (strengths, development areas, goals, a work/action table, follow‑up, and guidelines). Then:

1. The student submits the plan through the **existing journey submission flow**, and a **teacher/facilitator approves or requests revision** using the site's existing approval mechanism (do **not** invent a parallel approval system).
2. **All plan management/oversight (“plan control”) lives in the Admin area** of the target: admins can view and manage every student's skill plan and configure the `skill_plan` activity. (There is currently **no** plan control in the target, so you are building it fresh — nothing to move out of teacher/manager screens.)

### Locked design decisions (already agreed — do not re‑litigate)

- **Storage = dedicated tables.** Create real `plans`, `plan_sections`, `plan_works` tables (mirroring the source), linked to the `skill_plan` activity + student + the seeding assessment attempt. Do **not** cram the plan into a JSON blob.
- **Approval = existing teacher journey‑submission flow.** Reuse `StepSubmission` (`not_started → in_progress → submitted → approved`, plus the teacher "revise/send‑back" action) for status/approval/grade/teacher note. Do **not** add the old `initial/pending/approved/rejected` enum to the plan; derive plan state from the linked `StepSubmission`.
- **Admin gets management + oversight** on top of teacher approval.

## Ground rules

- **Never edit files in `bis.futureskills/`.** Read it only to understand behavior.
- **Follow the target's conventions in `bis.socitiesskill/CLAUDE.md` exactly** — especially the **Form Error Handling Standard** (always `sonner` `toast`, never `useToast`; use `handleFormError`, `FieldError`, `cn`; clear field error on change; reset errors on dialog open). Data fetching goes through `laravelGet/Post/Put/Patch` from `@/integrations/laravel/client` and the service objects in `src/services/`.
- **Arabic‑first, RTL UI.** All user‑facing strings are Arabic, matching the tone of existing pages. Keep `title_ar/title_en`, `name_ar/name_en` bilingual columns where the target already does.
- **Small, reviewable changes.** Work phase by phase. After each phase, run the build/migrations and report what changed. Do not proceed to the next phase if the current one doesn't compile/migrate.
- **Verify, don't assume.** File paths below are from a prior survey; open each file to confirm before editing. If a path or symbol differs, adapt to what's actually there and note the discrepancy.

---

## Background A — How the SOURCE feature works (condensed spec to reproduce)

Read these SOURCE files to confirm the behavior, then reproduce the *behavior* (not the Blade/DataTables implementation):

- Models: `bis.futureskills/app/Models/Plan.php`, `PlanSection.php`, `PlanWork.php`, and for context `Assessment.php`, `Assign.php`, `Answer.php`, `Skill.php`, `Category.php`, `Recommendation.php`.
- Controller (the important one — plan build + section/work CRUD + results math): `bis.futureskills/app/Http/Controllers/Member/AssessmentsController.php` (methods `showPlan`, `storePlanSection`, `updatePlanSection`, `deletePlanSection`, `storePlanWork`, `updatePlanWork`, `deletePlanWork`, `sendPlan`, `getSkillsByCategory`, `getCategoryLevel`).
- Review actions: `Admin/DashboardController.php`, `Manager/DashboardController.php`, `Teacher/DashboardController.php` (`approvePlan`, `rejectPlan`, `setPlanToPending`).
- View (the whole plan screen the user interacts with): `bis.futureskills/resources/views/member/plan.blade.php`.
- Routes: search `bis.futureskills/routes/*.php` for `plan`.

**Behavior summary:**

- A **Plan** is created for a student the first time they open their assessment result plan screen (`firstOrCreate`‑style). It references the assessment, the student's assessment attempt, the student, and their school/area/teacher.
- The screen shows, in order: (1) student info, (2) **assessment results summary** — per‑category and overall scores with level colors + recommendations, computed from the student's answers, (3) editable **strengths** and **development areas**, (4) editable **goals**, (5) a **work/action plan table** (rows: Category → Skill → Goal → Activity → Period → Support → Indicator), (6) **follow‑up** (activities / challenges / future steps), (7) **general guidelines**.
- Sections (3, 4, 6, 7) are `PlanSection` rows distinguished by an `item_type` enum. Table rows (5) are `PlanWork` rows.
- The student edits freely while the plan is a draft, then **submits for review**; a reviewer **approves** or **rejects with a reason** (send‑back), after which the student can edit and resubmit.

**Canonical enums / fields to preserve (from the source migrations):**

- `plan_sections.item_type` ∈ `strengths_point`, `fields_of_development`, `goals_selection`, `followup_activities`, `followup_challenges`, `followup_future_steps`, `guidelines`.
- `plan_works` columns: `category_id`, `skill_id`, `goal`, `activity`, `period`, `support`, `indicator` (all text nullable except the FKs).

---

## Background B — How the TARGET system works (facts you will build on)

Confirm each of these by opening the file before relying on it.

**Backend (`bis.socitiesskill/backend/`):**

- Journey model tree: `app/Models/Journey.php` → `JourneyPhase.php` → `JourneyStation.php` → `Activity.php`. An **Activity** (a.k.a. "step") has a **string `type` column** and a **`config_json` (array cast) column** for per‑type config. Steps also have `journey_id`, `phase_id`, `station_id`, `order`, `grade_upper/lower`, `approval_indicator`, `is_active`.
- **`skill_plan` is already a whitelisted activity type.** See the `STEP_TYPES` constant in `app/Http/Controllers/Api/Admin/JourneyStepController.php` (and `JourneyPhaseActivityController.php`). So admins can already create a `skill_plan` step; it just has no real behavior yet.
- **Assessment results** live in: `AssessmentAttempt.php` (has `status`, `total_score_percentage`, `level_id`, `passed`) → `StudentAnswer.php`, `AttemptCategoryScore.php` (per‑category `earned/total_points`, `score_percentage`, `level_id`), `AttemptSkillScore.php` (per‑skill scores). Categories and Skills belong to an Assessment.
- **Per‑activity student work + approval** lives in `StepSubmission.php` (`status` ∈ `not_started/in_progress/submitted/approved`, `content_json`, `grade_awarded`, `approved_by`, `approved_at`, `teacher_note_ar`; unique on `[step_id, student_id]`).
- **Pattern to mirror for "read the previous assessment's results":** look at `app/Domain/Journey/Actions/` — `GuidedReadingCategoryLoader` (finds the journey's pre‑assessment step via `config_json['assessment_id']`, loads the student's completed `AssessmentAttempt`, and returns category data) and `SyncAssessmentStepSubmission` (links an attempt to a `StepSubmission`). Your skill‑plan seeding logic follows the same shape.
- Student step payload is assembled in `app/Http/Controllers/Api/Student/StepController.php` (and/or `JourneyController.php`) — this is where type‑specific extras get attached to a step (e.g. `reading_categories`, `top_skills`, `assessment_id`, `current_attempt`). You'll attach the plan + assessment summary here.
- Routes: `bis.socitiesskill/backend/routes/api.php`, grouped by `Route::middleware(['auth:sanctum','active','role:admin|teacher|student'])`.

**Frontend (`bis.socitiesskill/src/`):**

- The student step **renderer switch** is in `src/pages/student/StepViewPage.tsx`. It already has `case 'skill_plan': return <SkillPlanStep {...props} />;` and passes type‑specific extras as props (e.g. `GuidedReadingStep ... readingCategories={payload.reading_categories ?? []}`, `CompassStep ... topSkills={payload.top_skills ?? []}`).
- `src/components/journey/steps/SkillPlanStep.tsx` **currently exists but is a stub** (a plain textarea). You will rebuild it into the full plan UI.
- Admin CRUD **reference pattern**: `src/pages/admin/SkillsPage.tsx` (state, load, create/edit dialogs, delete `AlertDialog`, `handleFormError`, `FieldError`, `ViewToggle`, `AdminLayout`, export). Copy this structure for the admin plans screen.
- Services: `src/services/adminApiService.ts` (the `adminApi` object with per‑resource `list/create/update/remove`), `src/services/studentApiService.ts` (student calls incl. `attempts.*` and `steps.*`). HTTP client: `src/integrations/laravel/client.ts` (`laravelGet/Post/Put/Delete/Patch`, `LaravelApiError`). Form error helpers: `src/lib/handle-form-error.ts`, `src/lib/field-errors.ts`, `src/components/ui/field-error.tsx`.
- Routing: `src/App.tsx` (React Router v6, `AdminRouteGuard` etc.). Admin nav/sidebar: `src/components/admin/AdminLayout.tsx` (sections built from arrays like `assessmentSystemItems`, `journeyItems`, rendered by `renderSection`).
- Journey TS types: `src/types/journey.ts`.
- Admin step type labels: `src/pages/admin/StepListPage.tsx` (make sure `skill_plan` has a readable label).

---

## Target data model (create exactly this)

New migrations in `bis.socitiesskill/backend/database/migrations/` (use the project's current timestamp; keep FK `onDelete` behavior consistent with neighboring migrations):

**`plans`**
- `id`
- `activity_id` → FK `activities.id`, **cascade on delete** (the `skill_plan` step this plan belongs to)
- `student_id` → FK `users.id`, cascade on delete
- `journey_id` → FK `journeys.id`, nullable, null on delete (denormalized for easy admin filtering)
- `assessment_attempt_id` → FK `assessment_attempts.id`, nullable, null on delete (the completed attempt that seeds this plan)
- `step_submission_id` → FK `step_submissions.id`, nullable, null on delete (carries approval status/grade/teacher note)
- `comment` text nullable
- timestamps
- **unique(`activity_id`, `student_id`)**

**`plan_sections`**
- `id`
- `plan_id` → FK `plans.id`, cascade on delete
- `item_type` enum: `strengths_point, fields_of_development, goals_selection, followup_activities, followup_challenges, followup_future_steps, guidelines`
- `description` text nullable
- `order` unsignedSmallInteger default 0
- timestamps

**`plan_works`**
- `id`
- `plan_id` → FK `plans.id`, cascade on delete
- `category_id` → FK `categories.id`, nullable, null on delete
- `skill_id` → FK `skills.id`, nullable, null on delete
- `goal`, `activity`, `period`, `support`, `indicator` — each text nullable
- `order` unsignedSmallInteger default 0
- timestamps

**Status mapping (no new status column):** draft = linked `StepSubmission` is `not_started`/`in_progress`; submitted‑for‑review = `submitted`; approved = `approved`; "rejected/send‑back" = teacher "revise" action returns the submission to `in_progress` and writes `teacher_note_ar`.

---

## Phase 0 — Recon & confirm (no code changes yet)

Do this first and **report a short findings note** before writing code:

1. Open the SOURCE files in *Background A* and confirm the plan build logic, the results math (how category/skill scores are computed), and the exact section/work fields.
2. Open the TARGET files in *Background B* and confirm: the `STEP_TYPES` constant contains `skill_plan`; the `Activity`, `AssessmentAttempt`, `AttemptCategoryScore`, `AttemptSkillScore`, `StepSubmission` models and columns; the exact signature of the student step payload assembly (`StepController`/`JourneyController`); the `GuidedReadingCategoryLoader` + `SyncAssessmentStepSubmission` action shapes; how `StepViewPage.tsx` passes props to step components; the current contents of `SkillPlanStep.tsx`; the `adminApi`/`studentApi` service shapes; and how `AdminLayout.tsx` builds nav sections.
3. Confirm **how the journey resolves the “assessment that came before”**: prefer `activity.config_json['assessment_id']` if set; otherwise the nearest preceding activity in the same journey whose `type` ∈ `assessment_pre, assessment, assessment_post`, ordered by phase `order` → station `order` → activity `order`. Note which mechanism GuidedReading uses and match it.

Report any mismatch between the assumptions above and reality, then proceed.

---

## Phase 1 — Backend (Laravel 12 API in `bis.socitiesskill/backend/`)

1. **Migrations** — create the three tables exactly as specified in *Target data model*. Run `php artisan migrate` and confirm success.

2. **Models** — `app/Models/Plan.php`, `PlanSection.php`, `PlanWork.php`:
   - `Plan`: `belongsTo` `Activity` (call it `step()` to match target vocabulary, alias `activity()` if convenient), `User` (`student()`), `Journey`, `AssessmentAttempt`, `StepSubmission`; `hasMany` `sections()` (ordered by `order`) and `works()` (ordered by `order`). Fillable per the columns.
   - `PlanSection`, `PlanWork`: `belongsTo Plan`; `PlanWork` also `belongsTo Category` and `Skill`.

3. **Assessment‑seeding action** — add `app/Domain/Journey/Actions/SkillPlanLoader.php` (mirror `GuidedReadingCategoryLoader`). Given a `skill_plan` step + student it:
   - resolves the seeding assessment (config_json → else preceding assessment step, per Phase 0.3),
   - loads the student's **latest completed** `AssessmentAttempt` for that assessment,
   - returns: the attempt summary (overall %, level with color, passed), `category_scores` (with category name_ar/en, earned/total, %, level+color, recommendations), `skill_scores` (skill name_ar/en, icon, color, %), and the assessment's `categories[]` + `skills[]` (for the work‑row dropdowns).
   - `firstOrCreate` the `Plan` for `[activity_id, student_id]`, storing `journey_id` and `assessment_attempt_id`. Also `firstOrCreate` the `StepSubmission` for `[step_id, student_id]` and link `plan.step_submission_id`.

4. **Attach plan data to the student step payload** — in `StepController@show` (or wherever type extras are attached), when `step.type === 'skill_plan'`, call `SkillPlanLoader` and attach: `plan` (with `sections` + `works`), `assessment_summary` (attempt + category_scores + skill_scores + recommendations), and `plan_options` (`categories[]`, `skills[]`). Keep it parallel to how `reading_categories`/`top_skills` are attached.

5. **Student plan mutation API** — new controller `app/Http/Controllers/Api/Student/SkillPlanController.php`, wired in `routes/api.php` under the existing `role:student` group. Enforce ownership (the plan's `student_id` must be the authenticated user) and that the linked submission is still editable (`not_started`/`in_progress`; block edits when `submitted`/`approved`). Endpoints:
   - `POST   student/journey/steps/{step}/plan/sections` — create (`item_type` in the enum, `description` required)
   - `PUT    student/journey/steps/{step}/plan/sections/{section}` — update
   - `DELETE student/journey/steps/{step}/plan/sections/{section}` — delete
   - `POST   student/journey/steps/{step}/plan/works` — create (`category_id`, `skill_id` valid + belonging to the seeding assessment; `goal` required; others optional)
   - `PUT    student/journey/steps/{step}/plan/works/{work}` — update
   - `DELETE student/journey/steps/{step}/plan/works/{work}` — delete
   - **Submit** reuses the existing `POST student/journey/steps/{step}/submit`. Extend its handler so that for `skill_plan` it validates the plan is non‑empty (e.g. at least the required sections and ≥1 work row — confirm the exact rule against the source `sendPlan`) before flipping the submission to `submitted`.
   - Validation must return Laravel **422** with per‑field messages (the frontend relies on this via `handleFormError`).

6. **Teacher review context** — the teacher approves via the **existing** journey‑submission endpoints (`teacher/journey/submissions/{submission}/approve` and `/revise`). Extend the **submission detail** response (e.g. `teacher/journey/submissions/{submission}` in the teacher controller) so that when `submission.step.type === 'skill_plan'` it includes the full plan (`sections`, `works`, and the `assessment_summary`) read‑only, so the teacher can judge it. Do **not** add new approval endpoints.

7. **Admin oversight API** — new controller `app/Http/Controllers/Api/Admin/SkillPlanController.php`, under the `role:admin` group in `routes/api.php`:
   - `GET    admin/skill-plans` — paginated list of every plan with `student`, `journey`, seeding `assessment`, derived status (from `step_submission.status`), `updated_at`; filters: `journey_id`, `status`, `student` search, `date_from/date_to`.
   - `GET    admin/skill-plans/{plan}` — full detail (sections, works, assessment summary, student, submission/approval state).
   - `DELETE admin/skill-plans/{plan}` — remove (admin housekeeping).
   - (Optional, only if trivial) `PUT admin/skill-plans/{plan}` for an admin override note.

**Phase 1 acceptance:** migrations run clean; `php artisan route:list` shows the new student + admin routes; a `tinker` or quick test can create a plan, add a section + work, and read the seeded assessment scores.

---

## Phase 2 — Frontend, student experience (`bis.socitiesskill/src/`)

1. **Types** — add `src/types/plan.ts`: `PlanItemType` union (the 7 enum values), `PlanSection`, `PlanWork`, `Plan`, and an `AssessmentSummary` shape (attempt + `category_scores[]` + `skill_scores[]` + `recommendations[]`) matching the Phase 1 payload.

2. **Student API** — extend `src/services/studentApiService.ts` with a `skillPlan` group that calls the Phase 1 endpoints: `sections.create/update/remove(stepId, …)`, `works.create/update/remove(stepId, …)`. Reuse the existing `steps.submit(stepId)` for submission. Keep the existing `wrap(await laravelPost(...))` style.

3. **Rebuild `src/components/journey/steps/SkillPlanStep.tsx`** into the full plan UI. It receives `step`, `submission`, `readOnly`, `onRefresh` (already passed by `StepViewPage`) — **also pass** `plan`, `assessmentSummary`, and `planOptions` (categories/skills) from the step payload, mirroring how `GuidedReadingStep` gets `readingCategories`. Update the `case 'skill_plan'` line in `src/pages/student/StepViewPage.tsx` to forward these props. The component renders, in order:
   1. **Assessment results summary** (read‑only) — per‑category and overall scores with level colors + recommendations, from `assessmentSummary`.
   2. **Strengths** and **Development areas** — `plan_sections` of type `strengths_point` / `fields_of_development`, with add/edit/delete.
   3. **Goals** — `goals_selection`, add/edit/delete.
   4. **Work/Action plan table** — `plan_works` rows: Category → Skill → Goal → Activity → Period → Support → Indicator. Category/Skill come from `planOptions` (skills filter by chosen category). Add/edit/delete rows.
   5. **Follow‑up** — `followup_activities`, `followup_challenges`, `followup_future_steps`.
   6. **Guidelines** — `guidelines`.
   7. **Submit** button → `studentApi.steps.submit(step.id)` then `onRefresh()`. When the submission is `approved` (or `readOnly`), render everything read‑only and show `teacher_note_ar` if present. When a teacher sent it back (`in_progress` with a note), show the note as a "revision requested" banner and allow editing again.
   - **Forms must follow `CLAUDE.md`'s standard**: `sonner` toasts, `handleFormError(err, setFieldErrors, '…')`, `<FieldError msg={…} />`, `cn(fieldErrors.x && 'border-destructive')`, clear field error on change, reset errors when opening an add/edit dialog. All labels Arabic/RTL.

**Phase 2 acceptance:** `npm run build` (and `tsc`) pass; opening a `skill_plan` step as a student shows the seeded assessment results and lets the student add/edit/delete sections + work rows and submit; approved plans render read‑only with the teacher note.

---

## Phase 3 — Frontend, Admin plan control (`bis.socitiesskill/src/`)

1. **Admin API** — add a `skillPlans` group to `src/services/adminApiService.ts`: `list(params)`, `get(id)`, `remove(id)` (and `update(id, data)` only if you added the optional backend route), calling `/admin/skill-plans*`.

2. **Admin page** — create `src/pages/admin/SkillPlansPage.tsx` **modeled on `src/pages/admin/SkillsPage.tsx`**: a searchable/filterable table of all student skill plans (columns: student, journey, seeding assessment, status badge, updated date, actions), with filters for journey/status/date, an Excel export, and a **read‑only detail view** (dialog or a `SkillPlanDetailPage`) that shows the full plan (assessment summary + sections + works + approval state). Delete via `AlertDialog`. Reuse `AdminLayout`, `AdminTableShell`, `ViewToggle`, and the same error‑handling helpers.

3. **Route** — register it in `src/App.tsx` under `AdminRouteGuard`: `"/admin/skill-plans"` → `SkillPlansPage` (and a detail route if you made a page). Add the import.

4. **Nav** — in `src/components/admin/AdminLayout.tsx`, add a menu item (new section, e.g. `إدارة الخطط`, or under the existing `الرحلات` section): `{ icon: <pick a lucide icon>, label: 'خطط المهارات', path: '/admin/skill-plans' }`, and render it with `renderSection`.

5. **Admin activity config (optional but recommended)** — in the existing admin journey **step editor** (where a `skill_plan` step is created/edited), surface the `config_json` fields the loader reads (e.g. optional explicit `assessment_id` link, `require_works` bool, `min_sections`, an Arabic `guidelines_template`). This is the "plan control" configuration surface for admins.

**Phase 3 acceptance:** admin sees a "خطط المهارات" nav item; the page lists real plans, filters, opens a read‑only detail, and can delete; build + `tsc` pass.

---

## Phase 4 — Teacher review rendering (`bis.socitiesskill/src/`)

Find the component that renders a submission for teacher approval (search `src/` for the teacher submission/approval detail view used by `teacher/journey/submissions`). When the submission's step type is `skill_plan`, render the plan read‑only (assessment summary + sections + works) above the existing approve / request‑revision controls, so the facilitator approves with full context. Reuse the existing approve/revise buttons — no new endpoints.

**Phase 4 acceptance:** a teacher opening a submitted skill plan sees the full plan and can Approve or Request revision; approving flips the student's view to read‑only with the note.

---

## Phase 5 — Verification & acceptance

1. **Backend tests** — add a Pest/PHPUnit feature test that: seeds a journey with an `assessment_pre` step then a `skill_plan` step; has a student complete the assessment; opens the `skill_plan` step and asserts the plan is auto‑created and seeded with the attempt's category/skill scores; adds a section + a work row; submits (submission → `submitted`); teacher approves (→ `approved`); asserts the admin list returns the plan. Run the full test suite.
2. **Migrations** — `php artisan migrate:fresh` on a scratch DB runs clean; rollback works.
3. **Frontend** — `npm run build` and type‑check pass with no new errors. Manually walk the student → teacher → admin path. Confirm `StepViewPage` switch and `StepListPage` label both handle `skill_plan`.
4. **Standards audit** — grep the new frontend files to confirm **no `useToast`**, all forms use `handleFormError` + `FieldError`, and every new API call goes through the `laravel*` client / service objects.
5. **Report** — summarize created/modified files per phase, the new routes, and anything that deviated from this prompt (with why).

---

## Appendix — quick reference

**`plan_sections.item_type` values:** `strengths_point`, `fields_of_development`, `goals_selection`, `followup_activities`, `followup_challenges`, `followup_future_steps`, `guidelines`.

**`plan_works` fields:** `category_id`, `skill_id`, `goal`, `activity`, `period`, `support`, `indicator`.

**New backend routes (target):**
```
# student (role:student)
GET/POST/PUT/DELETE  student/journey/steps/{step}/plan/sections[/{section}]
GET/POST/PUT/DELETE  student/journey/steps/{step}/plan/works[/{work}]
POST                 student/journey/steps/{step}/submit          (existing; extend for skill_plan)
# teacher (role:teacher) — existing, extend response only
GET                  teacher/journey/submissions/{submission}     (include plan when type=skill_plan)
POST                 teacher/journey/submissions/{submission}/approve | /revise   (existing)
# admin (role:admin)
GET                  admin/skill-plans
GET                  admin/skill-plans/{plan}
DELETE               admin/skill-plans/{plan}
```

**Key TARGET files to touch or extend:**
- `backend/database/migrations/*` (3 new), `backend/app/Models/{Plan,PlanSection,PlanWork}.php`
- `backend/app/Domain/Journey/Actions/SkillPlanLoader.php`
- `backend/app/Http/Controllers/Api/Student/{StepController(extend),SkillPlanController(new)}.php`
- `backend/app/Http/Controllers/Api/Admin/SkillPlanController.php` (new) + `JourneyStepController` (config surface)
- `backend/app/Http/Controllers/Api/Teacher/*` (submission detail — include plan)
- `backend/routes/api.php`
- `src/types/plan.ts`, `src/services/{studentApiService,adminApiService}.ts`
- `src/components/journey/steps/SkillPlanStep.tsx` (rebuild), `src/pages/student/StepViewPage.tsx` (props)
- `src/pages/admin/SkillPlansPage.tsx` (new), `src/App.tsx`, `src/components/admin/AdminLayout.tsx`, `src/pages/admin/StepListPage.tsx` (label)
- Teacher submission review component (search `src/` for the submissions approval view)

**Do not:** modify `bis.futureskills/`; introduce `useToast`; store the plan in `content_json`; add a parallel approval system; hardcode the seeding assessment (resolve it via config or journey order).
