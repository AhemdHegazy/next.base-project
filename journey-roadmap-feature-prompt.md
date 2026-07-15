# Claude Code Prompt — Interactive Journey Roadmap (admin preview + student progress map)

> Paste this whole document into Claude Code, running from the repo root
> (`D:\Projects\Devolopment\bis.socitiesskill`). This is mostly **frontend** work plus one
> small admin endpoint. Match existing conventions exactly. Target audience of the student view
> is **students**, so the visual must be friendly, interactive, and animated.

---

## Goal

Render the journey (e.g. `/admin/journeys/1`) as an **interactive visual roadmap** like the
program's official infographic — a connected path of milestones — instead of only the current
list/editor views. Two audiences:

- **Admin** — a read‑only **preview** so they can see the *shape* of the whole journey (all
  phases → stations → steps). Steps are clickable and show the step's details.
- **Student** — a **tab** on their journey that shows the same roadmap for **their own**
  progress: completed steps **colored**, upcoming steps **gray**, the step they're currently on
  **green + animated (pulsing)**, locked steps show a lock. Steps are **clickable** → the student
  sees **what they wrote**, **the facilitator's evaluation/note**, and **the grade**.

## ⚠️ Terminology — map to the CODE hierarchy (the image's Arabic is the source of truth)

The infographic has three nested levels. In this codebase they are:

| Image (Arabic) | Code entity | Examples |
|---|---|---|
| **المراحل** (big stages) | **`JourneyPhase`** (`journey.phases`) | المرحلة الأولى: التهيئة والانطلاق … |
| **المحطات** (mid groups) | **`JourneyStation`** (`phase.stations`) | المحطة الأولى: الاكتشاف والحافزية … |
| **الخطوات** (activities) | **`Activity`** = "step" (`station.steps` **and** `phase.activities`) | اللقاء التعريفي، مجالس السفراء … |

> The English words in the request ("stations"/"phases") were swapped relative to the code — use
> the mapping above: **Phase = مرحلة, Station = محطة, Step = خطوة.** This matches the image
> exactly: only **المرحلة الثانية** has محطات (stations); the other phases have steps attached
> **directly to the phase** — in code that's **`phase.activities`** (Activity rows with
> `station_id = null`). Render both `station.steps` and `phase.activities` as steps.

---

## What already exists (reuse, don't reinvent)

Read these first:

- **`src/types/journey.ts`** — `JourneyData`, `JourneyPhase`, `JourneyStation`, `JourneyStep`
  types + `STATUS_LABEL`, `STATUS_COLOR`. **Reuse these types.**
- **`src/pages/student/JourneyPage.tsx`** — already implements the exact progress logic you need:
  `isActivityFinished(step)` (= `submission?.status === 'approved'`), `isStationComplete`,
  `isPhaseComplete`, **`findCurrentStep(phases)`** (first non‑locked, non‑approved step), and the
  **animated current‑step markup** (`animate-ping` green dot) + status icons (approved=green
  check, submitted=amber clock, in_progress=blue, locked=Lock, else gray). **Extract these
  helpers into a shared module** `src/lib/journey-progress.ts` and import them in both the
  existing list view and the new roadmap (so behavior can't drift).
- **`GET /student/journey`** (`studentApi.journey()`) — already returns the full tree the student
  view needs, per phase: `stations[].steps[]` **and** `activities[]`, each step carrying
  `is_locked`, `type`, `grade_upper/lower`, `criterion_*_ar`, and
  `submission: { status, grade_awarded, teacher_note_ar, approved_at, … }` (external phases are
  already stripped for students). **No student‑side backend change is required.**
- **`GET /student/journey/steps/{step}`** (`studentApi.steps.get(stepId)`) — returns the full step
  + submission incl. the written `content_json`; use it to show "what the student wrote".
- **`src/pages/teacher/journey/StudentJourneyDetail.tsx`** — `TYPE_LABEL` map + read‑only step
  rendering to borrow; **`src/pages/admin/StepListPage.tsx`** exports `STEP_TYPE_LABELS`.
- **`src/pages/admin/JourneyEditorPage.tsx`** — the `/admin/journeys/:journeyId` page; add the
  "preview" entry point here.

Stack facts: Laravel 12 + Sanctum, `role:` middleware; React + TS + Tailwind + shadcn/ui, RTL
Arabic, sonner toasts, `adminApi`/`studentApi` service objects, routes in `src/App.tsx` behind
`AdminRouteGuard` / `StudentRouteGuard`.

---

## BACKEND (small — admin structure endpoint only)

The admin `JourneyController@show` loads `phases.stations.steps` but **not** the phase‑direct
`activities`, so the roadmap would miss those steps. Add a dedicated, normalized **map** endpoint.

### `backend/app/Http/Controllers/Api/Admin/JourneyController.php` — add `map()`

Return the same tree shape the student endpoint uses (so one frontend component fits both),
including external phases (admin sees the full structure) and both `stations[].steps[]` and
`activities[]`:

```php
public function map(Journey $journey): JsonResponse
{
    $journey->load(['phases' => fn ($q) => $q->orderBy('order')->with([
        'stations' => fn ($q) => $q->orderBy('order')->with([
            'steps' => fn ($q) => $q->orderBy('order'),
        ]),
        'activities' => fn ($q) => $q->orderBy('order'),   // phase-direct steps (station_id null)
    ])]);

    $stepShape = fn ($s) => [
        'id'                 => $s->id,
        'title_ar'           => $s->title_ar,
        'title_en'           => $s->title_en,
        'type'               => $s->type,
        'order'              => $s->order,
        'is_primary'         => $s->is_primary,
        'grade_upper'        => $s->grade_upper,
        'grade_lower'        => $s->grade_lower,
        'criterion_upper_ar' => $s->criterion_upper_ar,
        'criterion_lower_ar' => $s->criterion_lower_ar,
        'is_locked'          => false,   // structure view: no lock
        'submission'         => null,    // structure view: no per-student progress
    ];

    return $this->successResponse([
        'journey' => ['id' => $journey->id, 'title_ar' => $journey->title_ar, 'title_en' => $journey->title_en],
        'phases'  => $journey->phases->map(fn ($p) => [
            'id'             => $p->id,
            'title_ar'       => $p->title_ar,
            'title_en'       => $p->title_en,
            'order'          => $p->order,
            'duration_hours' => $p->duration_hours,
            'is_external'    => $p->is_external,
            'stations'       => $p->stations->map(fn ($st) => [
                'id'             => $st->id,
                'title_ar'       => $st->title_ar,
                'title_en'       => $st->title_en,
                'order'          => $st->order,
                'duration_hours' => $st->duration_hours,
                'steps'          => $st->steps->map($stepShape)->values(),
            ])->values(),
            'activities'     => $p->activities->map($stepShape)->values(),
        ])->values(),
    ]);
}
```

### Route — `backend/routes/api.php` (admin group, near the other `journeys/{journey}` routes)

```php
Route::get('journeys/{journey}/map', [AdminJourneyController::class, 'map']);
```

### `src/services/adminApiService.ts` — add to the `journeys` object

```ts
map: async (id: number) => wrap(await laravelGet(`/admin/journeys/${id}/map`)),
```

---

## FRONTEND

### 1) Extract shared progress helpers → `src/lib/journey-progress.ts`

Move `isActivityFinished`, `isStationComplete`, `isPhaseComplete`, and `findCurrentStep` out of
`StudentJourneyPage.tsx` into this module (typed with the `JourneyPhase`/`JourneyStep` types from
`src/types/journey.ts`), export them, and import them back in `StudentJourneyPage.tsx`. Add a
small helper `stepVisualState(step, isCurrent)` returning
`'done' | 'current' | 'available' | 'submitted' | 'locked' | 'upcoming'`:

```ts
export function stepVisualState(step: JourneyStep, isCurrent: boolean) {
  if (step.submission?.status === 'approved')  return 'done';       // colored + green check
  if (isCurrent)                                return 'current';    // green + animated pulse
  if (step.is_locked)                           return 'locked';     // gray + lock
  if (step.submission?.status === 'submitted')  return 'submitted';  // amber (under review)
  return step.is_locked ? 'upcoming' : 'available';                  // gray vs neutral
}
```

### 2) Shared component — `src/components/journey/JourneyRoadmap.tsx`

A reusable, **interactive, animated, RTL** roadmap. Props:

```ts
interface JourneyRoadmapProps {
  phases: JourneyPhase[];
  mode: 'structure' | 'progress';        // admin = structure, student = progress
  onStepClick?: (step: JourneyStep, ctx: { phase: JourneyPhase; station?: JourneyStation }) => void;
}
```

Visual/behavior spec (doesn't need to be a pixel replica of the infographic — aim for the same
*idea*: milestones connected along a path):

- **Layout**: one **section per phase**, stacked (vertical) with the phases connected top‑to‑bottom
  by a vertical connector line. Each phase header is a large **milestone node** (rounded pill or
  circle) showing the phase `title_ar` + `duration_hours` (e.g. «35 ساعة») and a per‑phase accent
  color (cycle a 4‑color palette so it echoes the gold→green→teal→blue of the reference).
- **Inside a phase**: render its **stations** as labeled sub‑groups (station `title_ar` +
  duration), and the phase's **`activities`** as a station‑less group. Within each group, lay the
  **steps** out as a connected **track** of node chips (a horizontal flex‑wrap row, or a serpentine
  column) joined by a connector line. Each step node = a circular status marker + the step
  `title_ar` beneath, and (when present) a small points badge `grade_upper`.
- **RTL**: `dir="rtl"`, progress flows right→left / top→bottom; the connector "fills" (accent
  color) up to and including completed steps, and is gray beyond.
- **Progress mode** (student): compute `current = findCurrentStep(phases)` once; color each node by
  `stepVisualState`: **done** = accent/green with a check, **current** = green with the existing
  **`animate-ping`** pulse (reuse the markup from `StudentJourneyPage`) + a «الخطوة الحالية» chip,
  **submitted** = amber clock, **locked** = gray + `Lock`, **upcoming** = gray outline. Reuse
  `STATUS_COLOR` from `src/types/journey.ts`.
- **Structure mode** (admin): no locks/progress — render all nodes in their phase accent color;
  mark `is_external` phases with a «خارجي» badge + dashed border.
- **Interactivity**: nodes are `<button>`s with hover lift (`hover:scale`/shadow) and focus rings;
  clicking calls `onStepClick`. Keep it responsive (wrap on small screens) and performant.

Keep all step‑type labels via the existing `STEP_TYPE_LABELS` / `TYPE_LABEL` maps.

### 3) Step detail drawer — `src/components/journey/StepDetailSheet.tsx`

A shadcn `Sheet` (or `Dialog`) opened by `onStepClick`. Two modes:

- **Student (progress)**: show the step title + type + points (`grade_lower`/`grade_upper`) and
  criteria; show the **submission review**: status (`STATUS_LABEL`), **grade**
  (`submission.grade_awarded` / `grade_upper`), **facilitator note** (`submission.teacher_note_ar`).
  Fetch the full step via `studentApi.steps.get(step.id)` to render **what the student wrote**
  (`submission.content_json`) — reuse the existing per‑type renderers under
  `src/components/journey/steps/*` where practical, else a readable text preview. If the step is
  actionable (not locked, not approved), include a primary button **«متابعة الخطوة»** →
  `navigate('/journey/steps/' + step.id)` (the existing `StepViewPage`). Locked steps show a
  «هذه الخطوة مقفلة» state.
- **Admin (structure)**: show step meta only — title, `STEP_TYPE_LABELS[type]`, points, criteria,
  `is_primary`. (No student submission in this context.)

Follow `CLAUDE.md`: sonner `toast.error('فشل تحميل الخطوة')` on fetch failure; RTL; loading state.

### 4) Admin — preview entry point

- **Route** in `src/App.tsx` (Admin section): 
  ```tsx
  import AdminJourneyMapPage from "./pages/admin/JourneyMapPage";
  <Route path="/admin/journeys/:journeyId/map" element={<AdminRouteGuard><AdminJourneyMapPage /></AdminRouteGuard>} />
  ```
- **New page** `src/pages/admin/JourneyMapPage.tsx`: `AdminLayout title="معاينة الرحلة"`, read
  `journeyId` from params, fetch `adminApi.journeys.map(id)`, render
  `<JourneyRoadmap phases={data.phases} mode="structure" onStepClick={openStepSheet} />` with
  `<StepDetailSheet mode="admin" …/>`. Include a back button to the editor.
- On **`JourneyEditorPage.tsx`**, add a button in the header (next to the existing actions, e.g.
  near the passport‑design button) **«معاينة تفاعلية»** → `navigate('/admin/journeys/'+id+'/map')`.

### 5) Student — roadmap tab

On **`src/pages/student/JourneyPage.tsx`**, add a **view toggle** at the top: **«قائمة»** (the
existing list) and **«الخريطة»** (the new roadmap), sharing the already‑fetched `JourneyData`
(no extra request). When «الخريطة» is active, render
`<JourneyRoadmap phases={data.phases} mode="progress" onStepClick={openStepSheet} />` +
`<StepDetailSheet mode="student" …/>`. Reuse the extracted helpers so the roadmap's current‑step
and completion states match the list exactly. Persist the chosen view in component state
(optionally `localStorage`, matching the app's `admin_*_view` pattern).

---

## Tests

Backend (Pest) — `backend/tests/Feature/Admin/JourneyMapTest.php`: seed a journey with a phase
that has a station+steps and a phase with direct `activities`; assert `GET /api/admin/journeys/{id}/map`
returns `phases[]` with nested `stations[].steps[]` and `activities[]`, includes external phases,
and that a non‑admin gets `403`.

Frontend — ensure `npm run build` (tsc) is clean and the extracted `journey-progress.ts` keeps
`StudentJourneyPage` behavior identical (the list still shows the same current/locked/approved
states).

---

## Definition of done / verification checklist

- [ ] Backend `vendor/bin/pint` clean · `composer analyze` no new errors · `php artisan test` green.
- [ ] Frontend `npm run build` clean · ESLint clean on new/edited files.
- [ ] **Admin**: `/admin/journeys/1` → «معاينة تفاعلية» opens the roadmap showing all phases,
      stations, and phase‑direct steps; clicking a step shows its details.
- [ ] **Student**: `/journey` → «الخريطة» tab shows the roadmap with completed steps colored,
      current step green + pulsing, upcoming gray, locked with a lock; the list and the map agree
      on which step is "current".
- [ ] **Student** step click shows their submission content, the facilitator note, and the grade;
      actionable steps offer «متابعة الخطوة» to the full step page.
- [ ] RTL + Arabic throughout; no regressions to the existing student list view or the journey editor.

## Constraints

1. Reuse `src/types/journey.ts` types and the extracted progress helpers — don't duplicate progress logic.
2. One shared `<JourneyRoadmap>` drives both audiences via the `mode` prop; admin = `structure`, student = `progress`.
3. Don't change the student journey API or the existing list view's behavior (only extract helpers + add a tab).
4. `map()` must include phase‑direct `activities` and external phases; keep the response shape aligned with the student `phases[]` so the component is source‑agnostic.
5. Keep it interactive + animated (hover, pulsing current step) but responsive and lightweight — no heavy chart libs; Tailwind + a little SVG/CSS is enough.
