# Claude Code Prompt — `community_forum` step: student worksheet + facilitator grading

> Paste this whole document into Claude Code, running from the repo root
> (`D:\Projects\Devolopment\bis.socitiesskill`). It repurposes the existing
> `community_forum` journey step into a graded worksheet. Match existing conventions exactly.

---

## Goal

Turn the **`community_forum`** step ("مجتمعات التطبيق المهاري") into an **interactive student
worksheet** that is submitted for review, then **graded by the facilitator**:

**Student enters** (one submission, styled like the two reference slides):
1. **community_expectations** — free text: «اكتب توقعاتك من المجتمع» (what they expect from the community).
2. For **each of the 4 skill‑domain categories** (المهارات الذهنية / الاجتماعية / الشخصية / الرقمية):
   - **description** — «الوصف»
   - **uses_in_practical_and_daily_life** — «الاستخدامات في الحياة العلمية واليومية»
   - **impact_on_individual_society** — «تأثيرها على الفرد والمجتمع»

**Facilitator (الميسر)** opens the submission, reads exactly what the student wrote, writes a
**text note**, and **awards either the lower or the higher grade** (tier). This is the platform's
existing approval flow — reuse it.

## Important context — this REPURPOSES the current behavior

Today `community_forum` renders a **social board** (`CommunityForumStep.tsx` posts to
`GroupBoard`/`GroupPost` with reactions/comments), and it is **not** a gradeable submission
(`community_forum` is absent from `StepController@validateContent` and from the `SUBMISSION_TYPES`
set). This change makes it a normal **submission step** like `reflection` / `guided_reading`
(student submits `content_json`, facilitator approves with tier + note).

- **Replace the student `CommunityForumStep` UI** with the worksheet below.
- **Do NOT delete** the `GroupBoard*`/`GroupPost` backend (controllers, routes, models) or the
  teacher community/nominations features — other steps (`knowledge_map`, `nominations_view`) and
  teacher tools still use them. Just stop using the board from *this* step's student component.

## Data model — `content_json` schema

```json
{
  "_type": "community_forum",
  "community_expectations": "…",
  "categories": [
    { "category_id": 1, "name_ar": "المهارات الذهنية",
      "description": "…", "uses_in_practical_and_daily_life": "…", "impact_on_individual_society": "…" },
    { "category_id": 2, "name_ar": "المهارات الرقمية",  "description": "…", "uses_in_practical_and_daily_life": "…", "impact_on_individual_society": "…" },
    { "category_id": 3, "name_ar": "المهارات الشخصية",  "description": "…", "uses_in_practical_and_daily_life": "…", "impact_on_individual_society": "…" },
    { "category_id": 4, "name_ar": "المهارات الاجتماعية","description": "…", "uses_in_practical_and_daily_life": "…", "impact_on_individual_society": "…" }
  ]
}
```

The 4 categories are the skill‑domain rows of the **`categories`** table (المهارات الذهنية/الرقمية/
الشخصية/الاجتماعية), seeded by `AssessmentCategoriesSeeder`.

---

## Files to read first (mirror them)

- **`src/components/journey/steps/ReflectionStep.tsx`** — the canonical student submit pattern
  (`studentApi.steps.submit(step.id, {...})`, `readOnly`, `onRefresh`, init from `submission.content_json`).
- **`src/components/journey/steps/GuidedReadingStep.tsx`** — a multi‑field, per‑category step +
  its exported **`GuidedReadingContentPreview`** (read‑only render reused by the facilitator).
- **`src/components/journey/steps/CommunityForumStep.tsx`** — the file you're rewriting.
- **`src/pages/student/StepViewPage.tsx`** — the `switch (step.type)` dispatch + the `StepData`
  type + how per‑type props are passed (e.g. `readingCategories={payload.reading_categories}`).
- **`backend/app/Http/Controllers/Api/Student/StepController.php`** — `show()` (add
  `extra['categories']`), `validateContent()` + `validateDraftContent()` (add cases),
  `normalizeGuidedReadingResponses()` (pattern to copy).
- **`backend/app/Http/Controllers/Api/Teacher/SubmissionController.php`** — `approve()` already
  does tier → `grade_upper`/`grade_lower` + `teacher_note_ar`. **No change needed.**
- **`src/pages/teacher/journey/StepApprovalView.tsx`** — the `ContentPreview` component (add a
  `community_forum` case) + the tier/note approve form (already works).
- **`src/pages/teacher/journey/StudentJourneyDetail.tsx`** — `SUBMISSION_TYPES` set (add
  `community_forum`). If `src/components/journey/StudentJourneyProgress.tsx` also defines a
  `SUBMISSION_TYPES`/type map, update it too.

Stack: Laravel 12 + Sanctum; React + TS + Tailwind + shadcn/ui, **RTL Arabic**, sonner toasts.

---

## BACKEND — `backend/app/Http/Controllers/Api/Student/StepController.php`

### 1) Load the 4 domain categories in `show()`

Alongside the other per‑type `$extra[...]` blocks, add:

```php
if ($step->type === 'community_forum') {
    // The four skill-domain categories (المهارات الذهنية/الرقمية/الشخصية/الاجتماعية).
    // If you run more than one assessment, scope to the active assessment's categories.
    $extra['categories'] = Category::orderBy('order')->get(['id', 'name_ar', 'name_en']);
}
```
(`Category` is already imported in this controller.)

### 2) Validate + normalize the worksheet

Add the `community_forum` arms to the two `match` statements:

```php
// in validateContent()
'community_forum' => $this->validateCommunityForum($request),

// in validateDraftContent()
'community_forum' => $this->validateCommunityForumDraft($request),
```

Add the three private methods (mirror `validateGuidedReading` + `normalizeGuidedReadingResponses`):

```php
private function validateCommunityForum(Request $request): array
{
    $request->validate([
        'community_expectations'                        => 'required|string|min:3|max:50000',
        'categories'                                    => 'required|array|min:1',
        'categories.*.category_id'                      => 'required|integer|exists:categories,id',
        'categories.*.description'                      => 'required|string|min:3|max:50000',
        'categories.*.uses_in_practical_and_daily_life' => 'required|string|min:3|max:50000',
        'categories.*.impact_on_individual_society'     => 'required|string|min:3|max:50000',
    ]);

    return $this->normalizeCommunityForum($request);
}

private function validateCommunityForumDraft(Request $request): array
{
    $request->validate([
        'community_expectations'                        => 'nullable|string|max:50000',
        'categories'                                    => 'nullable|array',
        'categories.*.category_id'                      => 'required_with:categories|integer',
        'categories.*.description'                      => 'nullable|string|max:50000',
        'categories.*.uses_in_practical_and_daily_life' => 'nullable|string|max:50000',
        'categories.*.impact_on_individual_society'     => 'nullable|string|max:50000',
    ]);

    return $this->normalizeCommunityForum($request);
}

private function normalizeCommunityForum(Request $request): array
{
    $rows  = collect($request->input('categories', []));
    $ids   = $rows->pluck('category_id')->map(fn ($i) => (int) $i)->filter()->unique();
    $names = Category::whereIn('id', $ids)->pluck('name_ar', 'id');

    return [
        '_type'                  => 'community_forum',
        'community_expectations' => trim((string) $request->input('community_expectations', '')),
        'categories'             => $rows->map(fn ($r) => [
            'category_id'                      => (int) $r['category_id'],
            'name_ar'                          => $names[(int) $r['category_id']] ?? ($r['name_ar'] ?? null),
            'description'                       => trim((string) ($r['description'] ?? '')),
            'uses_in_practical_and_daily_life' => trim((string) ($r['uses_in_practical_and_daily_life'] ?? '')),
            'impact_on_individual_society'     => trim((string) ($r['impact_on_individual_society'] ?? '')),
        ])->values()->all(),
    ];
}
```

> No new routes/controllers: the student already `POST`s `/student/journey/steps/{step}/submit`
> and `/save`; the facilitator already `POST`s `/teacher/journey/submissions/{submission}/approve`
> (tier + note) and `/revise`. `submit()`/`save()` already permit `community_forum`.

---

## FRONTEND — student worksheet

### 3) Shared read‑only view — `src/components/journey/steps/CommunityForumContentView.tsx`

A read‑only presentation of the submission (used by the student when `readOnly` and by the
facilitator preview). Props: `{ content: { community_expectations?: string; categories?: Array<{ category_id:number; name_ar?:string; description?:string; uses_in_practical_and_daily_life?:string; impact_on_individual_society?:string }> } | null }`.
Render the expectations block, then the 4 domain cards each showing the 3 labeled fields (use the
theme below). Empty fields render a muted «—».

### 4) Rewrite `src/components/journey/steps/CommunityForumStep.tsx`

Keep the exact props signature `{ step: StepData; submission: StepSubmissionSummary | null; readOnly: boolean; onRefresh: () => void }` and **add** `categories: { id:number; name_ar:string }[]`.

Behavior:
- Initialize form state from `submission?.content_json` (`community_expectations` + a map of
  `category_id → { description, uses…, impact… }`), seeded from the `categories` prop so all four
  domains always render (even when empty).
- **Two sections** in one submission (match the two slides): **(أ) توقعاتك من المجتمع** — a single
  large textarea; **(ب) تحليل المجالات الأربعة** — a **2×2 grid** of domain cards, each card has a
  green domain‑label header and three labeled textareas (الوصف / الاستخدامات في الحياة العلمية
  واليومية / تأثيرها على الفرد والمجتمع). You may present them as a two‑step wizard
  («التالي»/«السابق») or a single scroll — either way it's **one** `content_json` submission.
- **Actions** (hidden when `readOnly`): **«حفظ كمسودة»** → `studentApi.steps.save(step.id, payload)`;
  **«إرسال للمراجعة»** → `studentApi.steps.submit(step.id, payload)` then `onRefresh()`. `payload`
  = `{ community_expectations, categories: [{category_id, description, uses_in_practical_and_daily_life, impact_on_individual_society} × N] }`.
  Follow CLAUDE.md: sonner toasts (`toast.success('تم إرسال…')` / `toast.error('يجب ملء جميع الحقول')`),
  RTL, disabled/saving states. Client‑side: block submit if expectations or any of the 12 fields is empty.
- When `readOnly` **or** `submission.status === 'approved'`, render `<CommunityForumContentView content={submission?.content_json}/>` (plus, if approved, show `grade_awarded` and the facilitator note `teacher_note_ar`).

### 5) Pass categories in `src/pages/student/StepViewPage.tsx`

```tsx
case 'community_forum':   return <CommunityForumStep {...props} categories={payload.categories ?? []} />;
```

### Design — match the reference slides (themed, playful, RTL)

Style the worksheet to echo the two images (approximate palette — tune to brand tokens):

- panel/background: teal `#4E9A98`; domain **cards**: cream `#EFECD6` with a torn‑paper feel
  (rounded corners, soft shadow); **domain label header**: olive‑green pill `#86A15A` with white
  bold text; headings/labels: dark teal `#2E4E4E`; field separators: **dotted** bottom borders
  (`border-b border-dotted`) like the slides; a small "taped" tab accent on cards is a nice touch.
- Section (أ) mirrors slide 2 ("اكتب توقعاتك من المجتمع") — a single cream "paper" card with the
  expectations textarea. Section (ب) mirrors slide 1 — the 2×2 domain grid with the 3 fields each.
- Keep it **interactive**: focus states, autosize/enough rows, live "filled/empty" affordance,
  smooth wizard transitions if you use steps. The playful mascot/tree art is **optional** — the
  priority is the structured, themed, editable worksheet; approximate decoration with the theme
  colors / simple SVG rather than reproducing the illustration.

---

## FRONTEND — facilitator review & grading

The approval form (tier «مؤثر»=upper / «عادي»=lower + note) already exists in
`StepApprovalView.tsx` and `TeacherSubmissionController@approve`. Only the **content rendering**
needs the new type:

### 6) `src/pages/teacher/journey/StepApprovalView.tsx` — `ContentPreview`

Add a `community_forum` branch that renders `<CommunityForumContentView content={content as …} />`
(reuse the shared component from step 3), so the facilitator sees the expectations + the four
domains × three fields exactly as the student wrote them, then grades via the existing tier + note
form. (Mirror how the `guided_reading` branch reuses `GuidedReadingContentPreview`.)

### 7) Make it an approvable submission type

Add `'community_forum'` to the **`SUBMISSION_TYPES`** set in
`src/pages/teacher/journey/StudentJourneyDetail.tsx` (and in
`src/components/journey/StudentJourneyProgress.tsx` if it defines one), so the teacher's inline
per‑student view treats it as gradeable and renders its content. (The approval **queue** already
lists any `submitted` submission, so the dedicated `StepApprovalView` works once content renders.)

---

## Tests

Backend (Pest) — `backend/tests/Feature/Student/CommunityForumStepTest.php` and a teacher test:
- seed a journey `community_forum` step (with `grade_upper`/`grade_lower`, `is_primary=false`) + the
  4 categories + a student;
- `POST /api/student/journey/steps/{step}/submit` with expectations + 4 categories → `200`, submission
  `status='submitted'`, `content_json` normalized (has `_type`, `community_expectations`, 4 `categories`
  with `name_ar` filled);
- submit missing a field → `422`; `/save` accepts partial (draft, `status='in_progress'`);
- facilitator `POST /api/teacher/journey/submissions/{id}/approve` with `tier=lower` → `grade_awarded == grade_lower`;
  `tier=upper` → `grade_upper`; `note_ar` stored; a non‑owning teacher → `403`.

Frontend: `npm run build` clean; ESLint clean on edited files.

---

## Definition of done / checklist

- [ ] Backend `vendor/bin/pint` clean · `composer analyze` no new errors · `php artisan test` green.
- [ ] Frontend `npm run build` clean.
- [ ] Student opens a `community_forum` step → themed worksheet (expectations + 2×2 domains × 3
      fields); can save a draft and submit for review; validation blocks empty fields.
- [ ] After submit, the step shows as «قيد المراجعة»; the read‑only view shows what they wrote.
- [ ] Facilitator opens the submission → sees the full worksheet, writes a note, picks
      «مؤثر»(upper)/«عادي»(lower) → grade recorded = `grade_upper`/`grade_lower`; passport
      eligibility recompute fires (existing `CheckPassportEligibility` dispatch in `approve`).
- [ ] The group board and teacher community/nominations features are untouched (not deleted).

## Constraints

1. Reuse the existing submit/save/approve endpoints — **no new routes or controllers**.
2. One shared `CommunityForumContentView` for both the student read‑only view and the facilitator preview.
3. `content_json` uses the exact keys above (`community_expectations`, and per category
   `description` / `uses_in_practical_and_daily_life` / `impact_on_individual_society`).
4. Don't remove the `GroupBoard`/`GroupPost` backend or other board‑based steps — only the
   student `community_forum` component stops using the board.
5. RTL + Arabic throughout; sonner toasts + CLAUDE.md form rules.
