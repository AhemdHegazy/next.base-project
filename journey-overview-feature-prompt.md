# Claude Code Prompt — Enhanced Admin "Journey Overview" (متابعة الرحلة)

> Paste this whole document into Claude Code, running from the repo root
> (`D:\Projects\Devolopment\bis.socitiesskill`). It extends the existing
> `/admin/journey-overview` page + its controller. Do the backend first, then the
> frontend, then tests, then the verification checklist. Match existing conventions exactly.

---

## Goal

Upgrade the admin **متابعة الرحلة** page (`/admin/journey-overview`) so it has:

1. **Three tabs**: **المناطق** (areas), **المنسقون** (managers), **الميسرون** (teachers).
   *(Areas + teachers already exist; add the managers tab.)*
2. **Four top‑level counters**, each **clickable** → opens a filtered list of those users:
   - **عدد الطلاب** — number of students
   - **الرحلات المكتملة** — number of students who completed the journey
   - **حاصلون على جواز المعرفة المهاري** — number who earned the passport
   - **حاصلون على شارة المؤثر المهاري** — number who earned the badge
3. **Each area / manager / teacher row is clickable** → shows **all students in that scope** with their journey progress.
4. **Each student is clickable** → shows that **student's full journey + progress** (phases → stations → steps with grades + passport/badge status).

## How the metrics are defined (verified against the code)

There is one active `Journey` (`Journey::where('is_active', true)->first()`) with integer
`passport_threshold` and `badge_threshold`. **"Phase‑2 steps"** are the graded steps:
`Activity` rows where `journey_id = journey.id`, `station_id` is not null, `is_active = true`,
`grade_upper > 0`. A student's earned points = `sum(grade_awarded)` over their **approved**
`StepSubmission`s for those steps. Then:

- **جواز المعرفة المهاري (passport)** → a `PassportRecord` row exists for the student (the
  `CheckPassportEligibility` job creates it once earned ≥ `passport_threshold`).
  → **passport holders = `PassportRecord::count()`** (scoped by student set).
- **شارة المؤثر المهاري (badge)** → `PassportRecord.has_badge = true` (earned ≥ `badge_threshold`).
  → **badge holders = `PassportRecord::where('has_badge', true)->count()`** (scoped).
- **completed journey** → the student has **all** active graded phase‑2 steps **approved**
  (`approved_count === steps_count && steps_count > 0`).

  > This is intentionally distinct from "earned the passport" (which is threshold‑based on
  > points, not on finishing every step). If you'd rather define "completed" as "passport
  > issued", swap the completed check for `PassportRecord` existence — keep it as a single
  > expression so it's trivial to change. Use the all‑steps‑approved definition by default.

**Scoping** (matches the existing Manager journey controller):
- **area** → `users.area_id = :areaId`
- **manager** → students whose department = the manager's `department_id` (use the student's
  `department_id`, falling back to `school.department_id`)
- **teacher** → students linked via the `teacherAssignment` pivot (`teacher_id = :teacherId`)

## Constraints

- **Do not break** the existing overview response fields already consumed by the page
  (`summary.total_approved`, `summary.total_pending`, `summary.overall_pct`, and the
  `areas[]` / `teachers[]` rows' `approved_count/pending_count/steps_count/percentage`). **Add**
  new fields; don't remove old ones.
- Keep the controller style: `use ApiResponse`, return `{ success, data }`, in‑memory
  aggregation like the current `overview()`.
- All UI is **Arabic + RTL**, using `AdminLayout`, shadcn components, sonner toasts. Manager
  label = **المنسق/المنسقون**, teacher = **الميسر/الميسرون**.

---

## Files to read first (mirror them)

- `backend/app/Http/Controllers/Api/Admin/JourneyOverviewController.php` — the current `overview()` you're extending.
- `backend/app/Http/Controllers/Api/Teacher/JourneyController.php` — `studentDetail()` builds the per‑student phases→stations→steps payload; **reuse its shape** for the admin student endpoint.
- `backend/app/Http/Controllers/Api/Manager/JourneyController.php` — manager scoping (`department_id`) + per‑student summary rows.
- `backend/app/Jobs/CheckPassportEligibility.php`, `backend/app/Models/{PassportRecord,Journey,StepSubmission}.php` — passport/badge semantics.
- `src/pages/admin/JourneyOverviewPage.tsx` — the page you're extending (has 4 cards + areas/teachers tabs already).
- `src/pages/manager/JourneyPage.tsx` — the **inline drill‑down pattern** (overview ↔ student list) to reuse.
- `src/pages/teacher/journey/StudentJourneyDetail.tsx` — the phases/steps rendering + the `STATUS_ICON/STATUS_LABEL/STATUS_BG/TYPE_LABEL` maps to reuse for the admin student view (read‑only, no grading controls).
- `src/services/adminApiService.ts` — `adminApi.journeyOverview` (currently just `.get()`).

---

## BACKEND — `backend/app/Http/Controllers/Api/Admin/JourneyOverviewController.php`

### 1) Enhance `overview()`

Preload once (active journey, phase‑2 steps + total possible, all active students with area +
department, their approved/pending submissions grouped by student, and a passport map), then
compute the 4 counts per scope with a shared closure.

```php
$journey = Journey::where('is_active', true)->first();
if (! $journey) return $this->successResponse(null);

$phase2Steps = Activity::where('journey_id', $journey->id)
    ->whereNotNull('station_id')->where('is_active', true)
    ->where('grade_upper', '>', 0)
    ->get(['id', 'grade_upper']);
$phase2StepIds = $phase2Steps->pluck('id');
$stepsCount    = $phase2StepIds->count();
$totalPossible = (int) $phase2Steps->sum('grade_upper');

$students = User::where('role', 'student')->where('is_active', true)
    ->with('school:id,department_id')
    ->get(['id', 'name', 'area_id', 'department_id', 'school_id']);

$subsByStudent = StepSubmission::whereIn('student_id', $students->pluck('id'))
    ->whereIn('step_id', $phase2StepIds)
    ->get(['student_id', 'status', 'grade_awarded'])
    ->groupBy('student_id');

// student_id => has_badge (key present ⇒ has a passport)
$passportByStudent = PassportRecord::pluck('has_badge', 'student_id');

$countsFor = function (iterable $studentIds) use ($subsByStudent, $passportByStudent, $stepsCount, $totalPossible) {
    $c = ['students' => 0, 'completed' => 0, 'passports' => 0, 'badges' => 0,
          'approved' => 0, 'pending' => 0, 'earned' => 0];
    foreach ($studentIds as $sid) {
        $c['students']++;
        $subs = $subsByStudent->get($sid, collect());
        $approved = $subs->where('status', 'approved');
        $ac = $approved->count();
        $c['approved'] += $ac;
        $c['pending']  += $subs->where('status', 'submitted')->count();
        $c['earned']   += (int) $approved->sum('grade_awarded');
        if ($stepsCount > 0 && $ac >= $stepsCount) $c['completed']++;
        if ($passportByStudent->has($sid)) {
            $c['passports']++;
            if ($passportByStudent->get($sid)) $c['badges']++;
        }
    }
    $denom = $totalPossible * max($c['students'], 1);
    $c['percentage'] = $denom > 0 ? round(($c['earned'] / $denom) * 100, 1) : 0;
    return $c;
};

$row = fn (array $meta, array $c) => array_merge($meta, [
    'students_count' => $c['students'],
    'completed_count'=> $c['completed'],
    'passports_count'=> $c['passports'],
    'badges_count'   => $c['badges'],
    'approved_count' => $c['approved'],   // kept for the existing UI
    'pending_count'  => $c['pending'],    // kept
    'steps_count'    => $stepsCount,      // kept
    'percentage'     => $c['percentage'], // kept
]);
```

Build the three breakdowns:

```php
$byArea = $students->groupBy('area_id');
$byDept = $students->groupBy(fn ($s) => $s->department_id ?: $s->school?->department_id);

$areas = Area::all(['id', 'name_ar'])
    ->map(fn ($a) => $row(['id' => $a->id, 'name_ar' => $a->name_ar],
        $countsFor(($byArea[$a->id] ?? collect())->pluck('id'))))
    ->filter(fn ($r) => $r['students_count'] > 0)->values();

$managers = User::where('role', 'manager')->get(['id', 'name', 'department_id'])
    ->map(fn ($m) => $row(['id' => $m->id, 'name' => $m->name, 'department_id' => $m->department_id],
        $countsFor(($byDept[$m->department_id] ?? collect())->pluck('id'))))
    ->values();

$teachers = User::where('role', 'teacher')->where('is_active', true)
    ->with('students:id')->get(['id', 'name'])
    ->map(fn ($t) => $row(['id' => $t->id, 'name' => $t->name],
        $countsFor($t->students->pluck('id'))))
    ->values();

$all = $countsFor($students->pluck('id'));
```

Return (note the **new** summary keys + the existing ones kept):

```php
return $this->successResponse([
    'journey' => ['id' => $journey->id, 'title_ar' => $journey->title_ar],
    'summary' => [
        'total_students'     => $all['students'],
        'completed_journeys' => $all['completed'],   // NEW
        'passports_issued'   => $all['passports'],   // = PassportRecord count
        'badges_issued'      => $all['badges'],       // NEW
        'total_approved'     => $all['approved'],     // kept
        'total_pending'      => $all['pending'],      // kept
        'overall_pct'        => $all['percentage'],   // kept
    ],
    'areas'    => $areas,
    'managers' => $managers,   // NEW
    'teachers' => $teachers,
]);
```

### 2) New `students()` — list for every drill‑down + counter

`GET /admin/journey/students` with query params `scope` (`all|area|manager|teacher`),
`scope_id`, `filter` (`all|completed|passport|badge`), `search`, `per_page`.

```php
public function students(Request $request): JsonResponse
{
    $journey = Journey::where('is_active', true)->first();
    $phase2Steps = $journey ? Activity::where('journey_id', $journey->id)
        ->whereNotNull('station_id')->where('is_active', true)->where('grade_upper', '>', 0)
        ->get(['id', 'grade_upper']) : collect();
    $phase2StepIds = $phase2Steps->pluck('id');
    $stepsCount    = $phase2StepIds->count();
    $totalPossible = (int) $phase2Steps->sum('grade_upper');

    $query = User::where('role', 'student')->where('is_active', true)
        ->with(['school:id,name_ar', 'area:id,name_ar', 'teacherAssignment.teacher:id,name']);

    // ── scope ──
    switch ($request->scope) {
        case 'area':
            $query->where('area_id', (int) $request->scope_id); break;
        case 'manager':
            $deptId = User::where('id', $request->scope_id)->value('department_id');
            $query->where(fn ($q) => $q->where('department_id', $deptId)
                ->orWhereHas('school', fn ($q) => $q->where('department_id', $deptId))); break;
        case 'teacher':
            $query->whereHas('teacherAssignment', fn ($q) => $q->where('teacher_id', (int) $request->scope_id)); break;
    }

    // ── filter (counter drill-downs) ──
    if ($request->filter === 'passport') {
        $query->whereIn('id', PassportRecord::pluck('student_id'));
    } elseif ($request->filter === 'badge') {
        $query->whereIn('id', PassportRecord::where('has_badge', true)->pluck('student_id'));
    } elseif ($request->filter === 'completed' && $stepsCount > 0) {
        $completedIds = StepSubmission::whereIn('step_id', $phase2StepIds)->where('status', 'approved')
            ->selectRaw('student_id, count(*) as c')->groupBy('student_id')
            ->having('c', '>=', $stepsCount)->pluck('student_id');
        $query->whereIn('id', $completedIds);
    }

    if ($request->filled('search')) {
        $query->where(fn ($q) => $q->where('name', 'like', "%{$request->search}%")
            ->orWhere('email', 'like', "%{$request->search}%"));
    }

    $paginator = $query->orderBy('name')->paginate(min((int) $request->integer('per_page', 20), 100));

    // per-student summary for this page
    $ids  = collect($paginator->items())->pluck('id');
    $subs = StepSubmission::whereIn('student_id', $ids)->whereIn('step_id', $phase2StepIds)
        ->get(['student_id', 'status', 'grade_awarded'])->groupBy('student_id');
    $passport = PassportRecord::whereIn('student_id', $ids)->get(['student_id', 'has_badge'])->keyBy('student_id');

    $data = collect($paginator->items())->map(function ($s) use ($subs, $passport, $stepsCount, $totalPossible) {
        $my = $subs->get($s->id, collect());
        $approved = $my->where('status', 'approved');
        $ac = $approved->count();
        $earned = (int) $approved->sum('grade_awarded');
        return [
            'id'           => $s->id,
            'name'         => $s->name,
            'school'       => $s->school?->name_ar,
            'area'         => $s->area?->name_ar,
            'teacher_name' => $s->teacherAssignment?->teacher?->name,
            'approved_count' => $ac,
            'steps_count'    => $stepsCount,
            'earned'         => $earned,
            'total_possible' => $totalPossible,
            'percentage'     => $totalPossible > 0 ? round(($earned / $totalPossible) * 100, 1) : 0,
            'completed'      => $stepsCount > 0 && $ac >= $stepsCount,
            'has_passport'   => $passport->has($s->id),
            'has_badge'      => (bool) ($passport->get($s->id)->has_badge ?? false),
        ];
    });

    return response()->json(['success' => true, 'data' => [
        'data' => $data,
        'meta' => [
            'current_page' => $paginator->currentPage(), 'per_page' => $paginator->perPage(),
            'total' => $paginator->total(), 'last_page' => $paginator->lastPage(),
        ],
    ]]);
}
```

### 3) New `studentDetail()` — one student's full journey progress

`GET /admin/journey/students/{student}`. **Reuse the exact phases→stations→steps building
logic from `Teacher/JourneyController@studentDetail`** (copy its private `stepRow()` + phase
mapping into this controller, or extract a `Domain/Journey/Services/StudentJourneyProgress`
service used by both — extraction preferred but optional). Differences: **no teacher‑ownership
check** (admin sees any student — just `abort_unless($student->role === 'student', 404)`), and
**append passport/badge info**:

```php
public function studentDetail(User $student): JsonResponse
{
    abort_unless($student->role === 'student', 404);

    // … build $phases, $earned, $totalPoints exactly like Teacher/JourneyController@studentDetail …

    $passport = PassportRecord::where('student_id', $student->id)->first();

    return $this->successResponse([
        'student'      => ['id' => $student->id, 'name' => $student->name],
        'journey'      => $journey ? ['id' => $journey->id, 'title_ar' => $journey->title_ar] : null,
        'phases'       => $phases,
        'earned'       => $earned,
        'total_points' => $totalPoints,
        'passport'     => [
            'has_passport' => (bool) $passport,
            'has_badge'    => (bool) $passport?->has_badge,
            'total_score'  => $passport?->total_score,
            'pdf_url'      => $passport?->pdf_path ? \Storage::disk('public')->url($passport->pdf_path) : null,
            'badge_url'    => $passport?->badge_path ? \Storage::disk('public')->url($passport->badge_path) : null,
        ],
    ]);
}
```

> `guided_reading` enrichment in the teacher's `stepRow()` calls `GuidedReadingCategoryLoader`
> with the student id — keep passing `$student->id`. If you extract the shared service, move
> `stepRow()` + the phase map into it and have both controllers call it.

### 4) Routes — `backend/routes/api.php` (admin group)

Keep the existing `Route::get('journey/overview', …)`. Add:

```php
Route::get('journey/students',           [JourneyOverviewController::class, 'students']);
Route::get('journey/students/{student}', [JourneyOverviewController::class, 'studentDetail']);
```
(`{student}` → `User $student` implicit binding.)

---

## FRONTEND

### 1) `src/services/adminApiService.ts` — extend `journeyOverview`

```ts
journeyOverview: {
  get:           async () => wrap(await laravelGet('/admin/journey/overview')),
  students:      async (p?: Params) => wrap(await laravelGet('/admin/journey/students', toQueryParams(p))),
  studentDetail: async (id: number) => wrap(await laravelGet(`/admin/journey/students/${id}`)),
},
```

### 2) Rework `src/pages/admin/JourneyOverviewPage.tsx`

Keep `AdminLayout title="متابعة الرحلة"` and the existing look. Use an **inline drill state
machine** (like `ManagerJourneyPage`), with a رجوع (back) button in the header:

```ts
type View =
  | { mode: 'overview' }
  | { mode: 'students'; scope: 'all'|'area'|'manager'|'teacher'; scopeId?: number;
      filter: 'all'|'completed'|'passport'|'badge'; title: string }
  | { mode: 'student'; studentId: number; studentName: string };
```

**Overview mode:**
- **4 clickable stat cards** (make each a `<button>`), from `summary`:
  - إجمالي الطلاب → `students({ scope:'all', filter:'all' })`, title «جميع الطلاب»
  - الرحلات المكتملة (`completed_journeys`) → `filter:'completed'`, title «الطلاب المكملون للرحلة»
  - جواز المعرفة المهاري (`passports_issued`) → `filter:'passport'`, title «الحاصلون على جواز المعرفة المهاري»
  - شارة المؤثر المهاري (`badges_issued`) → `filter:'badge'`, title «الحاصلون على شارة المؤثر المهاري»
  (Icons e.g. `Users`, `CheckCircle`, `Award`, `Medal`. Keep the existing overall progress bar.)
- **Tabs**: `['areas','managers','teachers']` → labels «المناطق», «المنسقون», «الميسرون».
- Each tab renders a table. **Add columns** for the four counts: الطلاب (`students_count`),
  مكتمل (`completed_count`), جواز (`passports_count`), شارة (`badges_count`), plus the existing
  التقدم progress bar. Keep the areas/teachers row shapes; the managers rows have the same
  fields. **Make each row clickable** (cursor‑pointer + hover) → `students({ scope:<tab‑singular>, scopeId:row.id, filter:'all' })`
  with title e.g. «طلاب منطقة {name_ar}» / «طلاب المنسق {name}» / «طلاب الميسر {name}».

**Students mode** (`view.mode === 'students'`):
- Header shows `view.title` + a back button to overview.
- Fetch `adminApi.journeyOverview.students({ scope, scope_id: scopeId, filter, search, per_page })`.
- Table columns: الطالب (name) · المدرسة (school) · الميسر (teacher_name) · النقاط (`earned / total_possible`) · الحالة (badges: مكتمل if `completed`, جواز if `has_passport`, شارة if `has_badge`) · التقدم (`percentage` progress bar). Add a search box + simple pagination (meta).
- **Each row clickable** → `{ mode:'student', studentId:s.id, studentName:s.name }`.

**Student mode** (`view.mode === 'student'`):
- Back button → returns to the previous students list (keep the previous `students` view in
  state so back restores its scope/filter).
- Fetch `adminApi.journeyOverview.studentDetail(studentId)`.
- Render a **read‑only** journey‑progress view built from the response (`phases[].stations[].steps[]`
  + `phase.activities[]`, plus `earned`, `total_points`, `passport`). **Reuse the visual system
  from `src/pages/teacher/journey/StudentJourneyDetail.tsx`** — its `STATUS_ICON`, `STATUS_LABEL`,
  `STATUS_BG`, `TYPE_LABEL` maps and the phase → station → step layout — but **omit all grading
  controls** (no approve/revise, no `Select`/note textarea). Show per step: title, type label,
  status icon+label, and `grade_awarded / grade_upper` when present. At the top show a summary
  banner: earned/total points + progress %, and passport/badge chips (جواز المعرفة المهاري /
  شارة المؤثر المهاري) driven by `passport.has_passport` / `passport.has_badge` (link the
  `pdf_url` / `badge_url` when present). Consider extracting this into a shared
  `src/components/journey/StudentJourneyProgress.tsx` so the teacher page can reuse it later
  (optional).

Follow `CLAUDE.md`: sonner `toast.error('فشل تحميل …')` on load failures; RTL throughout;
loading states («جارٍ التحميل…»); empty states («لا توجد بيانات»).

> No `src/App.tsx` route changes are required (the drill‑downs are inline). If you'd rather have
> deep‑linkable URLs, you may instead add `/admin/journey-overview/students` and
> `/admin/journey/students/:studentId` routes — but inline drill (matching `ManagerJourneyPage`)
> is the expected approach.

---

## Tests (Pest) — `backend/tests/Feature/Admin/JourneyOverviewTest.php`

Setup (mirror existing admin tests): `uses(RefreshDatabase::class)`; seed an active `Journey`
(with `passport_threshold`/`badge_threshold`), one assessment/journey phase→station→steps with
`grade_upper`, some students across an area/department/teacher, `StepSubmission`s (approved +
submitted), and a couple of `PassportRecord`s (one with `has_badge = true`). `actingAs($admin, 'sanctum')`.

Cover:
- `GET /api/admin/journey/overview` returns `summary` with `total_students`, `completed_journeys`,
  `passports_issued`, `badges_issued`, and non‑empty `areas` / `managers` / `teachers` arrays,
  each row exposing `students_count/completed_count/passports_count/badges_count`.
- `completed_journeys` counts only students whose approved phase‑2 step count equals the total
  step count; `badges_issued` counts only `has_badge` passports.
- `GET /api/admin/journey/students?filter=passport` returns only students with a passport;
  `?filter=badge` only badge holders; `?filter=completed` only fully‑approved students.
- `GET /api/admin/journey/students?scope=area&scope_id=…` (and `scope=manager`, `scope=teacher`)
  returns only that scope's students.
- `GET /api/admin/journey/students/{student}` returns `phases`, `earned`, `total_points`,
  `passport.has_passport/has_badge`; and `404` for a non‑student id.
- A non‑admin (teacher) gets `403` on these routes.

---

## Definition of done / verification checklist

Backend (`backend/`): `vendor/bin/pint` clean · `composer analyze` no new errors · `php artisan test` green.
Frontend (repo root): `npm run build` clean · ESLint clean on edited files · the existing
`ManagerJourneyPage`/teacher pages still compile.

Manual smoke test (`/admin/journey-overview`):
- [ ] Four counters show numbers; clicking each opens the matching filtered student list.
- [ ] المناطق / المنسقون / الميسرون tabs each list rows with the 4 counts; clicking a row lists that scope's students.
- [ ] Clicking a student opens their journey with per‑step status/grades + passport/badge chips.
- [ ] Back buttons return correctly (student → list → overview).
- [ ] The old summary numbers/progress bar still render (no removed fields).
