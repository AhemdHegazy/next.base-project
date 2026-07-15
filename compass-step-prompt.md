# Claude Code Prompt — `compass` step ("البوصلة المهارية"): worksheet + passport rules

> Paste this whole document into Claude Code, running from the repo root
> (`D:\Projects\Devolopment\bis.socitiesskill`). It **reshapes the existing `compass` step**
> (schema + UI) and changes **passport eligibility**. Match existing conventions exactly. This
> follows the community_forum / knowledge_map worksheet pattern, plus real passport logic.

---

## Goal

Rebuild the **`compass`** step ("البوصلة المهارية") as an interactive worksheet in **two parts**,
and change how the **جواز المعرفة المهاري (passport)** is issued.

### Part A — «التوجه المهاري للطالب» (4 fields, image 2)
1. **top_performing_categories** — «أعلى المجالات أداءً وفق نتائج القياس المهاري»: **choose one or
   more categories** (the 4 skill domains). Show each domain's measured score % from the assessment
   as a hint and pre‑highlight the strongest.
2. **skills_drawn_to** — «المهارات التي تميل لها»: **choose one or more skills** (from `skills`).
3. **skills_actually_applied** — «المهارات التي تطبقها فعليًا»: **one or more skills**.
4. **skills_with_impact** — «المهارات التي يظهر فيها تأثير»: **one or more skills**.

### Part B — «المسار المستقبلي» (image 3)
- Show the 4 categories as cards; the student **selects exactly ONE** category → that card
  **maximizes** and the others **minimize to a side rail**.
- The selected category reveals **two dropdowns** (single‑select each), sourced from
  **`career_paths`** filtered by that category:
  - **chosen_path** — first dropdown = `career_paths` where `type = 'path'` for the category.
  - **chosen_role** — second dropdown = `career_paths` where `type = 'role'` for the category.

### Passport rules (business logic)
- **The category selected in Part B is the category on which the student earns the passport** —
  the passport's domain/category = compass `chosen_category_id` (not the auto‑resolved top category).
- **The passport cannot be issued until the student finishes the last activity of the last
  non‑external phase** — i.e. all actionable steps in non‑external phases are approved (equivalent
  to "finished the journey" under the sequential unlock model).

## Screens / display
- **Image 1** = the **definition/intro** header (compass motif + the descriptive paragraph +
  «اصنع قرارك» + the motivational question). Read‑only.
- **Image 2** = **Part A**: four white speech‑bubble cards, each an interactive multi‑select.
- **Image 3** = **Part B**: the four domain cards with the select‑one‑to‑expand behavior + the two dropdowns.

## Important — this changes the existing compass schema

`compass` today stores `{ skills: [{skill_id, action_plan, …}], chosen_category_id }` and its UI is
a skills‑action‑plan list. You're **replacing** that schema + UI. Update **every** consumer:
`CompassStep.tsx` (rewrite), the `compass` case in `StepApprovalView.tsx`'s `ContentPreview`
(rewrite), and `StepController@validateCompass`/`validateCompassDraft` (rewrite). `compass` is
already in `SUBMISSION_TYPES` and the tier+note approval already works — keep that.

## Data model — new `content_json`

```json
{
  "_type": "compass",
  "top_performing_categories": [{ "id": 1, "name": "المهارات الذهنية" }],
  "skills_drawn_to":          [{ "id": 3, "name": "الإبداع والابتكار" }],
  "skills_actually_applied":  [{ "id": 3, "name": "الإبداع والابتكار" }],
  "skills_with_impact":       [{ "id": 5, "name": "التعلم والتفاعل الرقمي" }],
  "chosen_category_id": 2,
  "chosen_category_name": "المهارات الرقمية",
  "chosen_path": { "id": 42, "name": "مطور تطبيقات" },
  "chosen_role": { "id": 55, "name": "مبتكر رقمي" },
  "top_category_id": 2
}
```
(`top_category_id` is kept = `chosen_category_id` for backward compatibility.)

---

## Files to read first

- **`src/components/journey/steps/CompassStep.tsx`** — the file you're rewriting (keeps props
  `step/submission/readOnly/onRefresh/topSkills/compass`, add `skills` + `careerPaths`).
- **`src/components/journey/steps/CommunityForumStep.tsx` / `KnowledgeMapStep.tsx`** — sibling
  worksheet pattern (edit form + shared read‑only view + save/submit) if already built.
- **`src/pages/student/StepViewPage.tsx`** — the `compass` dispatch + `CompassData`/`StepData` types.
- **`backend/app/Http/Controllers/Api/Student/StepController.php`** — `show()` compass extras
  (`top_skills`, `compass`), `validateCompass()`/`validateCompassDraft()` (rewrite), `normalizeGuidedReadingResponses()` (pattern).
- **`backend/app/Jobs/CheckPassportEligibility.php`** — passport issuance (you change category + add the completion gate).
- **`backend/app/Domain/Passport/Services/TopCategoryResolver.php`** — `resolve()` → `{categories:[{category_id,name_ar,score_percentage,…}], top_category_id, top_category}` (fallback source).
- **`backend/app/Models/CareerPath.php`** (`category_id`,`name`,`type`,`category()`), **`Skill.php`**, **`Category.php`**.
- **`src/pages/teacher/journey/StepApprovalView.tsx`** — `ContentPreview` `compass` case (rewrite) + the tier/note approve form (unchanged).
- **UI kit**: `src/components/ui/toggle-group.tsx` (use `type="multiple"` for chip multi‑selects),
  `checkbox.tsx`, `select.tsx`.

Stack: Laravel 12 + Sanctum; React + TS + Tailwind + shadcn/ui, **RTL Arabic**, sonner toasts.

---

## BACKEND

### 1) `StepController@show()` — compass extras

Keep the existing `top_skills` + `compass` blocks and add skills + career_paths (import
`App\Models\Skill`, `App\Models\CareerPath` if needed):

```php
if ($step->type === 'compass') {
    // existing: $extra['top_skills'] = …; $extra['compass'] = app(TopCategoryResolver::class)->resolve(...);
    $extra['skills']       = Skill::orderBy('name_ar')->get(['id', 'name_ar']);
    $extra['career_paths'] = CareerPath::orderBy('category_id')->orderBy('order')
        ->get(['id', 'name', 'type', 'category_id']);
}
```

### 2) `validateCompass` / `validateCompassDraft` / `normalizeCompass` (rewrite)

Replace the current compass validators with:

```php
private function validateCompass(Request $request): array
{
    $request->validate([
        'top_performing_categories'   => 'required|array|min:1',
        'top_performing_categories.*' => 'integer|exists:categories,id',
        'skills_drawn_to'             => 'required|array|min:1',
        'skills_drawn_to.*'           => 'integer|exists:skills,id',
        'skills_actually_applied'     => 'required|array|min:1',
        'skills_actually_applied.*'   => 'integer|exists:skills,id',
        'skills_with_impact'          => 'required|array|min:1',
        'skills_with_impact.*'        => 'integer|exists:skills,id',
        'chosen_category_id'          => 'required|integer|exists:categories,id',
        'chosen_path_id'              => 'nullable|integer|exists:career_paths,id',
        'chosen_role_id'              => 'nullable|integer|exists:career_paths,id',
    ]);

    return $this->normalizeCompass($request);
}

private function validateCompassDraft(Request $request): array
{
    $request->validate([
        'top_performing_categories'   => 'nullable|array',
        'top_performing_categories.*' => 'integer|exists:categories,id',
        'skills_drawn_to'             => 'nullable|array',
        'skills_drawn_to.*'           => 'integer|exists:skills,id',
        'skills_actually_applied'     => 'nullable|array',
        'skills_actually_applied.*'   => 'integer|exists:skills,id',
        'skills_with_impact'          => 'nullable|array',
        'skills_with_impact.*'        => 'integer|exists:skills,id',
        'chosen_category_id'          => 'nullable|integer|exists:categories,id',
        'chosen_path_id'              => 'nullable|integer|exists:career_paths,id',
        'chosen_role_id'              => 'nullable|integer|exists:career_paths,id',
    ]);

    return $this->normalizeCompass($request);
}

private function normalizeCompass(Request $request): array
{
    $catNames   = Category::pluck('name_ar', 'id');
    $skillNames = Skill::pluck('name_ar', 'id');
    $pathNames  = CareerPath::pluck('name', 'id');

    $mapCats   = fn ($ids) => collect($ids ?? [])->map(fn ($i) => ['id' => (int) $i, 'name' => $catNames[(int) $i]   ?? null])->values()->all();
    $mapSkills = fn ($ids) => collect($ids ?? [])->map(fn ($i) => ['id' => (int) $i, 'name' => $skillNames[(int) $i] ?? null])->values()->all();

    $catId  = $request->input('chosen_category_id') ? (int) $request->input('chosen_category_id') : null;
    $pathId = $request->input('chosen_path_id') ? (int) $request->input('chosen_path_id') : null;
    $roleId = $request->input('chosen_role_id') ? (int) $request->input('chosen_role_id') : null;

    return [
        '_type'                     => 'compass',
        'top_performing_categories' => $mapCats($request->input('top_performing_categories')),
        'skills_drawn_to'           => $mapSkills($request->input('skills_drawn_to')),
        'skills_actually_applied'   => $mapSkills($request->input('skills_actually_applied')),
        'skills_with_impact'        => $mapSkills($request->input('skills_with_impact')),
        'chosen_category_id'        => $catId,
        'chosen_category_name'      => $catId ? ($catNames[$catId] ?? null) : null,
        'chosen_path'               => $pathId ? ['id' => $pathId, 'name' => $pathNames[$pathId] ?? null] : null,
        'chosen_role'               => $roleId ? ['id' => $roleId, 'name' => $pathNames[$roleId] ?? null] : null,
        'top_category_id'           => $catId,   // backward-compat
    ];
}
```

### 3) `backend/app/Jobs/CheckPassportEligibility.php` — passport rules

Add `use App\Models\Category;`. Insert the **completion gate** and switch the **category source**.
Place the gate before the points check; switch the category where `$topCategory` is resolved:

```php
// ── Completion gate: all actionable steps in NON-external phases must be approved ──
// (auto/view steps are excluded; passport is issued only after the journey's last activity)
$autoTypes = ['passport', 'badge', 'progress_report', 'nominations_view', 'final_report'];
$actionableStepIds = Activity::where('journey_id', $journey->id)
    ->where('is_active', true)
    ->whereNotIn('type', $autoTypes)
    ->whereDoesntHave('phase', fn ($q) => $q->where('is_external', true))  // same pattern as Student\JourneyController
    ->pluck('id');

if ($actionableStepIds->isNotEmpty()) {
    $approvedActionable = StepSubmission::where('student_id', $this->studentId)
        ->whereIn('step_id', $actionableStepIds)
        ->where('status', 'approved')
        ->count();
    if ($approvedActionable < $actionableStepIds->count()) {
        return; // journey not finished yet → no passport
    }
}

// ── (keep) points threshold ──
if ($totalEarned < $passportThreshold) return;
$hasBadge = $totalEarned >= $badgeThreshold;

// ── Passport category = compass chosen category (fallback: measured top category) ──
$compassStep = Activity::where('journey_id', $journey->id)->where('type', 'compass')->first();
$chosenCategoryId = null;
if ($compassStep) {
    $compassSub = StepSubmission::where('step_id', $compassStep->id)
        ->where('student_id', $this->studentId)->first();
    $chosenCategoryId = data_get($compassSub?->content_json, 'chosen_category_id');
}
$topCategory = $chosenCategoryId
    ? Category::find((int) $chosenCategoryId)
    : app(TopCategoryResolver::class)->resolve($this->studentId)['top_category'];
```
Keep the rest as‑is (`fields_json['domain'] = $topCategory?->name_ar`, `'category_id' => $topCategory?->id`, PDF/badge generation). Because steps unlock sequentially, "all actionable approved" == "finished the last activity"; if you prefer to gate on *only* the single last step, compute the max‑ordered actionable step and require it approved — keep it one clearly‑commented block either way.

> No new routes/controllers: student `submit`/`save` and teacher `approve` already handle `compass`.

---

## FRONTEND

### 4) Shared read‑only view — `src/components/journey/steps/CompassContentView.tsx`

Props `{ content: CompassContent | null }`. Render: Part A (the four fields as chip lists of the
stored `{id,name}` items) and Part B (chosen category + chosen path + chosen role). Empty → «—».

### 5) Rewrite `src/components/journey/steps/CompassStep.tsx`

Props: keep `step/submission/readOnly/onRefresh/topSkills/compass`, **add**
`skills: {id:number;name_ar:string}[]` and
`careerPaths: {id:number;name:string;type:'path'|'role';category_id:number}[]`.

Sections (a wizard «التالي/السابق» or a single scroll — one submission either way):
- **Intro** — the definition header (image 1): compass motif + the paragraph
  «تمكين الطالب الموهوب من فهم تصوراته المهارية…» + «اصنع قرارك» tag + the motivational question.
- **Part A — «التوجه المهاري للطالب»** (image 2): four speech‑bubble cards:
  1. **أعلى المجالات أداءً** → multi‑select over the 4 categories (`compass.categories`), showing each
     domain's `score_percentage` and marking `compass.top_category_id`. Store `top_performing_categories` (ids).
  2/3/4. **تميل لها / تطبقها فعليًا / يظهر فيها تأثير** → multi‑select over `skills`. Use shadcn
     `ToggleGroup type="multiple"` (chips) or a checkbox‑chip list.
- **Part B — «المسار المستقبلي»** (image 3): render the 4 categories as cards; selecting one sets
  `chosen_category_id`, **maximizes** that card, and **minimizes the others into a side rail**
  (click a minimized chip to switch). The expanded card shows two shadcn `Select`s:
  - **المسار** (path) options = `careerPaths.filter(c => c.category_id === chosen && c.type === 'path')` → `chosen_path_id`.
  - **الدور** (role) options = `careerPaths.filter(c => c.category_id === chosen && c.type === 'role')` → `chosen_role_id`.
  Add an inline hint: «هذا هو المجال الذي ستحصل فيه على جواز المعرفة المهاري».
- **Actions** (hidden when `readOnly`): «حفظ كمسودة» → `studentApi.steps.save(step.id, payload)`;
  «إرسال للمراجعة» → `studentApi.steps.submit(step.id, payload)` then `onRefresh()`. `payload` sends
  the four id‑arrays + `chosen_category_id` + `chosen_path_id` + `chosen_role_id`. Client‑side: block
  submit if any field is empty (each field ≥ 1 selection) or no category chosen. sonner toasts, RTL.
- When `readOnly`/approved → `<CompassContentView content={submission?.content_json}/>` + (if approved) `grade_awarded` + `teacher_note_ar`.

### 6) `src/pages/student/StepViewPage.tsx` — dispatch

```tsx
case 'compass':
  return <CompassStep {...props}
    topSkills={payload.top_skills ?? []} compass={payload.compass ?? null}
    skills={payload.skills ?? []} careerPaths={payload.career_paths ?? []} />;
```

### 7) `src/pages/teacher/journey/StepApprovalView.tsx` — `ContentPreview` compass case

Replace the current `compass` branch (which renders the old `content.skills`) with
`<CompassContentView content={content as …}/>`. The tier «مؤثر»(upper)/«عادي»(lower) + note form is
unchanged.

### Design — match the reference slides (peach theme, RTL)

Approximate palette (tune to brand tokens): background peach `#EAD1BD`; section/label tabs olive
`#A8A45E` on brown `#8A7A4A` with white bold text («اصنع قرارك» / «التوجه المهاري للطالب» /
«المسار المستقبلي»); headings dark brown `#3E3A2F`; **Part A** = white rounded speech‑bubble cards;
**Part B** = cream torn‑paper cards `#EDEBD8` with green `#86A15A` label headers. The explorer/scout
+ compass illustration is **optional** — reproduce the color language, not the artwork. Keep it
**interactive**: chip toggles, the expand/collapse category selection, the two dropdowns, smooth
transitions, focus states.

---

## Tests (Pest)

`backend/tests/Feature/Student/CompassStepTest.php` + passport test:
- seed active journey (with `passport_threshold`), phases (incl. one `is_external=true`), stations +
  steps, a `compass` step, `skills`, `categories`, `career_paths` (path+role rows), a student.
- `submit` compass with the 4 fields + chosen category/path/role → `200`, `status='submitted'`,
  `content_json` normalized (arrays of `{id,name}`, `chosen_category_name`, `chosen_path`, `chosen_role`);
  missing a required field → `422`; `/save` accepts partial.
- **Passport category**: complete everything so the passport issues; assert the created
  `PassportRecord.category_id === compass chosen_category_id` (not the measured top category).
- **Completion gate**: with points ≥ threshold but the **last non‑external actionable step not yet
  approved**, dispatching `CheckPassportEligibility` creates **no** passport; after approving that
  last step, it **does**. Steps under an **external** phase being unfinished must **not** block issuance.
- facilitator `approve` compass with `tier=lower`/`upper` → `grade_lower`/`grade_upper`.

Frontend: `npm run build` clean; ESLint clean.

---

## Definition of done / checklist

- [ ] Backend `vendor/bin/pint` clean · `composer analyze` no new errors · `php artisan test` green.
- [ ] Frontend `npm run build` clean.
- [ ] Student `compass` step shows the intro, Part A (4 multi‑selects with score hints), Part B
      (select‑one‑category expands + path/role dropdowns from career‑paths); save draft + submit; validation works.
- [ ] Facilitator sees the full compass worksheet and grades with tier + note.
- [ ] Passport's category equals the compass‑chosen category.
- [ ] Passport is withheld until the last non‑external‑phase activity is approved; external‑phase
      steps don't block it.
- [ ] No other step type or the board features regressed.

## Constraints

1. Reuse existing `submit`/`save`/`approve` endpoints — **no new routes/controllers**.
2. One shared `CompassContentView` for the student read‑only view and the facilitator preview.
3. Update **all** compass consumers when changing the schema (student step, `ContentPreview`, validators).
4. Passport category = compass `chosen_category_id` (fallback to measured top only if compass missing).
5. The completion gate uses the app's non‑external pattern
   (`whereDoesntHave('phase', is_external=true)`) and excludes auto/view step types; document it as one block.
6. RTL + Arabic throughout; sonner toasts + CLAUDE.md form rules.
