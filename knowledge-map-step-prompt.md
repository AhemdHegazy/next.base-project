# Claude Code Prompt — `knowledge_map` step: student mind‑map worksheet + facilitator grading

> Paste this whole document into Claude Code, running from the repo root
> (`D:\Projects\Devolopment\bis.socitiesskill`). It repurposes the `knowledge_map` journey step
> into a graded "خرائط المعرفة" worksheet. Match existing conventions exactly. This mirrors the
> `community_forum` worksheet work — reuse the same patterns.

---

## Goal

Turn the **`knowledge_map`** step ("خرائط المعرفة") into an **interactive student worksheet**
submitted for review, then **graded by the facilitator** (write a note + award the lower or the
higher grade — the platform's existing tier approval).

**Student fills** (one submission, styled like the two reference slides):

1. **expectations** — «اكتب توقعاتك» (slide 1), free text.
2. **skill_id** — «اسم المهارة»: **choose a skill from a list** (the `skills` table).
3. **definition_and_goal** — «مفهومها والهدف منها»: text.
4. **related_value_id** — «القيم المرتبطة بالمهارة»: **a dropdown sourced from `/admin/career-paths`**
   (the `career_paths` records, grouped by domain — "قائمة منسدلة بكل مجال").
5. **governing_principles** — «المبادئ الحاكمة للمهارة: كيف استخدم المهارة؟»: text.
6. **mature_behaviors** — «السلوكيات الناضجة للمهارة: كيف تظهر المهارة في أفعالي؟»: text.
7. **applied_contexts** — «السياقات التطبيقية للمهارة» → «اختر من السياقات التالية: (اجتماعية، تعليمية، مهنية، ذاتية)»: multi‑select of the 4 fixed contexts.
8. **improvement_after_applying** — «ما الذي سيتحسن بعد تطبيق المهارة؟»: text.

**Facilitator (الميسر)** opens the submission, reads what the student entered, writes a **text note**,
and awards the **lower or higher grade** (tier) — reuse the existing approval flow (no change to it).

## Important context — this REPURPOSES the current behavior (same as community_forum)

Today `knowledge_map` renders a **social board** (`KnowledgeMapStep.tsx` posts to `GroupPost`
with `{description, uses_in_life, impact_on_society}`) and is **not** a gradeable submission
(absent from `StepController@validateContent` and from `SUBMISSION_TYPES`). This change makes it a
normal **submission step** like `reflection`/`guided_reading`/`community_forum`.

- **Replace the student `KnowledgeMapStep` UI** with the worksheet below.
- **Do NOT delete** the `GroupBoard`/`GroupPost` backend or other board‑based steps — only stop
  using the board from *this* student component.

> Prerequisite: the **career‑paths** feature is already implemented in this repo (`CareerPath`
> model, `career_paths` table, `/admin/career-paths`). The related‑value dropdown reads from it;
> if `career_paths` is empty, that dropdown just shows no options (field is optional).

## Data model — `content_json` schema

```json
{
  "_type": "knowledge_map",
  "expectations": "…",
  "skill_id": 3,
  "skill_name": "الإبداع والابتكار",
  "definition_and_goal": "…",
  "related_value_id": 42,
  "related_value": "مبتكر حلول",
  "governing_principles": "…",
  "mature_behaviors": "…",
  "applied_contexts": ["اجتماعية", "تعليمية"],
  "improvement_after_applying": "…"
}
```

The 4 applied contexts are fixed: **اجتماعية، تعليمية، مهنية، ذاتية**.

---

## Files to read first (mirror them)

- **`src/components/journey/steps/CommunityForumStep.tsx`** — if the sibling community_forum
  worksheet was already built, copy its structure (edit form + shared read‑only view + save/submit).
- **`src/components/journey/steps/ReflectionStep.tsx`** — the canonical submit pattern
  (`studentApi.steps.submit/save`, `readOnly`, `onRefresh`, init from `submission.content_json`).
- **`src/components/journey/steps/KnowledgeMapStep.tsx`** — the file you're rewriting.
- **`src/pages/student/StepViewPage.tsx`** — the `switch (step.type)` dispatch + `StepData` type.
- **`backend/app/Http/Controllers/Api/Student/StepController.php`** — `show()` (add
  `extra[...]`), `validateContent()` + `validateDraftContent()` (add cases),
  `normalizeGuidedReadingResponses()` (pattern to copy).
- **`backend/app/Models/CareerPath.php`** (`category_id`, `name`, `type`, `order`, `category()`),
  **`backend/app/Models/Skill.php`** (`name_ar`).
- **`backend/app/Http/Controllers/Api/Teacher/SubmissionController.php`** — `approve()` (tier →
  `grade_upper`/`grade_lower` + `teacher_note_ar`). **No change needed.**
- **`src/pages/teacher/journey/StepApprovalView.tsx`** — the `ContentPreview` component (has a
  JSON‑dump fallback; add a `knowledge_map` case) + the tier/note approve form (already works).
- **`src/pages/teacher/journey/StudentJourneyDetail.tsx`** — `SUBMISSION_TYPES` (add `knowledge_map`).

Stack: Laravel 12 + Sanctum; React + TS + Tailwind + shadcn/ui, **RTL Arabic**, sonner toasts.

---

## BACKEND — `backend/app/Http/Controllers/Api/Student/StepController.php`

### 1) Load skills + related values in `show()`

Add (import `App\Models\Skill` and `App\Models\CareerPath` at the top if not present):

```php
if ($step->type === 'knowledge_map') {
    $extra['skills'] = Skill::orderBy('name_ar')->get(['id', 'name_ar']);

    // القيم المرتبطة — options from /admin/career-paths, grouped by domain (category).
    $extra['related_values'] = CareerPath::with('category:id,name_ar')
        ->orderBy('category_id')->orderBy('order')
        ->get(['id', 'name', 'type', 'category_id'])
        ->map(fn ($cp) => [
            'id'            => $cp->id,
            'name'          => $cp->name,
            'type'          => $cp->type,
            'category_id'   => $cp->category_id,
            'category_name' => $cp->category?->name_ar,
        ]);
}
```

### 2) Validate + normalize the worksheet

Add the arms to both `match` statements in `validateContent()` / `validateDraftContent()`:

```php
'knowledge_map' => $this->validateKnowledgeMap($request),        // in validateContent()
'knowledge_map' => $this->validateKnowledgeMapDraft($request),   // in validateDraftContent()
```

Add the private methods:

```php
private function validateKnowledgeMap(Request $request): array
{
    $request->validate([
        'expectations'               => 'required|string|min:3|max:50000',
        'skill_id'                   => 'required|integer|exists:skills,id',
        'definition_and_goal'        => 'required|string|min:3|max:50000',
        'related_value_id'           => 'nullable|integer|exists:career_paths,id',
        'governing_principles'       => 'required|string|min:3|max:50000',
        'mature_behaviors'           => 'required|string|min:3|max:50000',
        'applied_contexts'           => 'required|array|min:1',
        'applied_contexts.*'         => ['string', Rule::in(['اجتماعية', 'تعليمية', 'مهنية', 'ذاتية'])],
        'improvement_after_applying' => 'required|string|min:3|max:50000',
    ]);

    return $this->normalizeKnowledgeMap($request);
}

private function validateKnowledgeMapDraft(Request $request): array
{
    $request->validate([
        'expectations'               => 'nullable|string|max:50000',
        'skill_id'                   => 'nullable|integer|exists:skills,id',
        'definition_and_goal'        => 'nullable|string|max:50000',
        'related_value_id'           => 'nullable|integer|exists:career_paths,id',
        'governing_principles'       => 'nullable|string|max:50000',
        'mature_behaviors'           => 'nullable|string|max:50000',
        'applied_contexts'           => 'nullable|array',
        'applied_contexts.*'         => ['string', Rule::in(['اجتماعية', 'تعليمية', 'مهنية', 'ذاتية'])],
        'improvement_after_applying' => 'nullable|string|max:50000',
    ]);

    return $this->normalizeKnowledgeMap($request);
}

private function normalizeKnowledgeMap(Request $request): array
{
    $skillId = $request->input('skill_id') ? (int) $request->input('skill_id') : null;
    $valueId = $request->input('related_value_id') ? (int) $request->input('related_value_id') : null;

    return [
        '_type'                      => 'knowledge_map',
        'expectations'               => trim((string) $request->input('expectations', '')),
        'skill_id'                   => $skillId,
        'skill_name'                 => $skillId ? Skill::whereKey($skillId)->value('name_ar') : null,
        'definition_and_goal'        => trim((string) $request->input('definition_and_goal', '')),
        'related_value_id'           => $valueId,
        'related_value'              => $valueId ? CareerPath::whereKey($valueId)->value('name') : null,
        'governing_principles'       => trim((string) $request->input('governing_principles', '')),
        'mature_behaviors'           => trim((string) $request->input('mature_behaviors', '')),
        'applied_contexts'           => array_values($request->input('applied_contexts', [])),
        'improvement_after_applying' => trim((string) $request->input('improvement_after_applying', '')),
    ];
}
```
(Import `Illuminate\Validation\Rule` if not already imported.)

> No new routes/controllers: the student already `POST`s `/student/journey/steps/{step}/submit`
> and `/save`; the facilitator already `POST`s `/teacher/journey/submissions/{submission}/approve`.

---

## FRONTEND — student worksheet

### 3) Shared read‑only view — `src/components/journey/steps/KnowledgeMapContentView.tsx`

Read‑only render of the submission (used by the student when `readOnly` and by the facilitator
preview). Props: `{ content: KnowledgeMapContent | null }`. Show, in labeled blocks: skill_name
(اسم المهارة), definition_and_goal (مفهومها والهدف منها), related_value (القيم المرتبطة), governing_principles
(المبادئ الحاكمة), mature_behaviors (السلوكيات الناضجة), applied_contexts (chips), improvement_after_applying,
and expectations (توقعات الطالب). Empty fields render a muted «—».

### 4) Rewrite `src/components/journey/steps/KnowledgeMapStep.tsx`

Keep the props `{ step: StepData; submission: StepSubmissionSummary | null; readOnly: boolean; onRefresh: () => void }`
and **add** `skills: { id:number; name_ar:string }[]` and
`relatedValues: { id:number; name:string; type:string; category_id:number; category_name:string }[]`.

Behavior:
- Initialize state from `submission?.content_json` for all 8 fields (`applied_contexts` as a string[]).
- **Fields**:
  - **اسم المهارة** → shadcn `Select` from `skills` (value = `skill_id`).
  - **مفهومها والهدف منها** → `Textarea` (`definition_and_goal`).
  - **القيم المرتبطة بالمهارة** → `Select` from `relatedValues`, **grouped by `category_name`**
    (use `SelectGroup`/`SelectLabel` per domain), value = `related_value_id`.
  - **المبادئ الحاكمة للمهارة (كيف استخدم المهارة؟)** → `Textarea` (`governing_principles`).
  - **السلوكيات الناضجة للمهارة (كيف تظهر المهارة في أفعالي؟)** → `Textarea` (`mature_behaviors`).
  - **السياقات التطبيقية** → **multi‑select** of the 4 fixed contexts (checkbox chips) → `applied_contexts`.
  - **ما الذي سيتحسن بعد تطبيق المهارة؟** → `Textarea` (`improvement_after_applying`).
  - **اكتب توقعاتك** → `Textarea` (`expectations`).
- **Actions** (hidden when `readOnly`): «حفظ كمسودة» → `studentApi.steps.save(step.id, payload)`;
  «إرسال للمراجعة» → `studentApi.steps.submit(step.id, payload)` then `onRefresh()`. `payload` =
  all fields above (send `applied_contexts` as an array). Client‑side: block submit if any required
  field is empty or no context is chosen. sonner toasts, RTL, saving/disabled states (CLAUDE.md).
- When `readOnly` **or** `submission.status === 'approved'`, render
  `<KnowledgeMapContentView content={submission?.content_json}/>` (plus, if approved, the
  `grade_awarded` and facilitator note `teacher_note_ar`).

### 5) Pass the data in `src/pages/student/StepViewPage.tsx`

```tsx
case 'knowledge_map':
  return <KnowledgeMapStep {...props} skills={payload.skills ?? []} relatedValues={payload.related_values ?? []} />;
```

### Design — match the reference slides (mind‑map, themed, RTL)

Echo the two "خرائط المعرفة" slides (approximate palette — tune to brand tokens):

- background cream `#F6EFD6` inside an olive‑green frame `#C9CE8F`; a central **«خرائط المعرفة»**
  node = olive‑green circle `#7E7B3B` with white bold text; field labels sit on **brush‑stroke**
  chips cycling teal `#3E8E8E`, mustard‑yellow `#E9D24E`, orange `#E8965A`.
- **Layout**: on desktop, arrange the field cards around the central node (mind‑map feel) with
  simple connector lines (CSS/SVG); on mobile, stack them. Slide‑1 section («اكتب توقعاتك») is a
  large rounded input box with the map/globe motif; the illustration (map, speech bubbles, person)
  is **optional** — reproduce the color language, not the artwork.
- Keep it **interactive**: focus states, the two selects (skill + grouped related‑value), context
  chips toggling, autosize textareas, smooth transitions. Priority = a structured, themed, editable
  worksheet over a pixel‑perfect illustration.

---

## FRONTEND — facilitator review & grading

### 6) `src/pages/teacher/journey/StepApprovalView.tsx` — `ContentPreview`

Add a `knowledge_map` branch (before the JSON‑dump fallback) that renders
`<KnowledgeMapContentView content={content as …}/>` (reuse step 3), so the facilitator sees all
fields as the student wrote them, then grades via the existing tier + note form. (Mirror how the
`guided_reading` branch reuses `GuidedReadingContentPreview`.)

### 7) Make it an approvable submission type

Add `'knowledge_map'` to the **`SUBMISSION_TYPES`** set in
`src/pages/teacher/journey/StudentJourneyDetail.tsx` (and in
`src/components/journey/StudentJourneyProgress.tsx` if it defines one). The approval **queue**
already lists any `submitted` submission, so `StepApprovalView` works once content renders.

---

## Tests

Backend (Pest) — `backend/tests/Feature/Student/KnowledgeMapStepTest.php` + teacher test:
- seed a `knowledge_map` step (with `grade_upper`/`grade_lower`, `is_primary=false`), some `skills`,
  a `career_paths` row, a student;
- `POST /api/student/journey/steps/{step}/submit` with all fields → `200`, `status='submitted'`,
  normalized `content_json` (has `_type`, `skill_name` resolved, `related_value` resolved,
  `applied_contexts` array);
- submit missing a required field, or an invalid `applied_contexts` value → `422`; `/save` accepts
  partial (draft, `status='in_progress'`);
- facilitator `approve` with `tier=lower` → `grade_awarded == grade_lower`; `tier=upper` → `grade_upper`;
  note stored; non‑owning teacher → `403`.

Frontend: `npm run build` clean; ESLint clean on edited files.

---

## Definition of done / checklist

- [ ] Backend `vendor/bin/pint` clean · `composer analyze` no new errors · `php artisan test` green.
- [ ] Frontend `npm run build` clean.
- [ ] Student opens a `knowledge_map` step → themed mind‑map worksheet: expectations, skill select,
      definition/goal, related‑value dropdown grouped by domain (from career‑paths), governing
      principles, mature behaviors, applied‑contexts multi‑select, improvement text; save draft +
      submit; validation blocks empty fields.
- [ ] After submit → «قيد المراجعة»; read‑only view shows what they wrote.
- [ ] Facilitator opens the submission → sees the full worksheet, writes a note, picks
      «مؤثر»(upper)/«عادي»(lower) → grade = `grade_upper`/`grade_lower`; passport eligibility
      recompute fires (existing `CheckPassportEligibility` in `approve`).
- [ ] Board and other board‑based steps untouched.

## Constraints

1. Reuse the existing submit/save/approve endpoints — **no new routes or controllers**.
2. One shared `KnowledgeMapContentView` for both the student read‑only view and the facilitator preview.
3. `content_json` uses the exact keys above; `applied_contexts` is an array limited to
   اجتماعية/تعليمية/مهنية/ذاتية; `related_value_id` references `career_paths.id` (nullable).
4. Don't remove the `GroupBoard`/`GroupPost` backend or other board‑based steps.
5. RTL + Arabic throughout; sonner toasts + CLAUDE.md form rules.
