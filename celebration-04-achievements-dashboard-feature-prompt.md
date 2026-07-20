# Claude Code Prompt — C4 · «الاحتفاءات» page + enriched student dashboard

> Paste this whole document into Claude Code, running from the repo root
> (`D:\Projects\Devolopment\bis.socitiesskill`). **Run after C1** (`celebration-01-state-engine`); pairs
> with C2/C3. One backend aggregation endpoint, then the two surfaces, then verify. Match `CLAUDE.md`, and
> apply the `dataviz` skill for the progress chart.

---

## Goal

Two surfaces that make the student's journey feel like a story of achievements:

**A. New «الاحتفاءات» page** (`/achievements`, sidebar link):
- **At the top:** the earned **جواز المعرفة** and **بادج المؤثر المهاري** — view + download — or an
  encouraging "keep going" state.
- **All completed activities** with **encouraging messages**, each activity's **points**, and the overall
  **progress + motivation** line.

**B. Enriched dashboard** (`/dashboard`) — replace the three empty «—» tiles with real data:
- **Number of activities** in the current journey, **completed** activities, **grade out of 100**
  (percentage), and the **teacher (ميسّر) name**.
- A **progress‑over‑time chart** (points across the days).
- The **جواز المعرفة** and **بادج المؤثر** (with download) when earned — the celebration itself is handled
  by C2's `CelebrationHost`; this shows the standing artifacts.
- The activity log (recent approved/graded activities with their messages).

## Data that already exists (verified)

- `App\Domain\Journey\Services\StudentJourneyProgress::build(User)` → `phases → stations → steps`, each
  step with `submission.{status, grade_awarded, teacher_note_ar, updated_at}`, `grade_upper`, plus top‑level
  `earned`, `total_points`, `counts{total,finished,awaiting,remaining}`. **Reuse it** — don't re‑walk steps.
- `Api/Student/JourneyController@index`/`@progress` already compute `earned_points`, `total_points`,
  `score_percentage`, `approved_count`, `total_steps`. `@teacher` → `studentApi.teacher()` returns the
  assigned teacher `{id,name,email,phone}`.
- `useAchievement()` (C1) for passport/badge status + `pdfUrl`/`badgeUrl`/`coverImageUrl`/`domain`.
- `StepSubmission` has `approved_at` (set on approval — see `SubmissionController@approve`) and
  `grade_awarded`; `Activity` has `title_ar`, `grade_upper`. `src/lib/journey-thresholds.ts`
  (`motivationalMessage`). `StudentLayout` sidebar (`navSections`), `App.tsx` student routes under
  `StudentRouteGuard`. If C‑previous `StudentPassportViewer` (from `passport-student-viewer-feature-prompt`)
  exists, reuse it; otherwise show the passport cover/badge images with download links.
- Charting: check `package.json` — if **recharts** is present use it (shadcn chart style), else a small
  inline SVG area chart. Follow the `dataviz` skill for palette/legibility (domain/teal accent, works in
  light & dark).

## Scope decisions (don't re‑ask)

- **One backend aggregation endpoint `GET /student/dashboard`** (`Api/Student/DashboardController@index`)
  assembles everything server‑side: counts, points, percentage, teacher name, a recent **activity log**,
  and a **daily timeline** for the chart. Cleaner than 4 client calls.
- **Activity log** = approved, graded steps, newest first: `{ step_id, title_ar, grade_awarded,
  grade_upper, teacher_note_ar, approved_at }`. The encouraging message = `teacher_note_ar` when present,
  else generated on the client from the score ratio.
- **Timeline** = cumulative approved points by day: group approved submissions by `date(approved_at)`,
  sum `grade_awarded`, accumulate → `[{ date: 'YYYY-MM-DD', points }]` (cumulative). Empty until the first
  approval.
- **The «الاحتفاءات» page reuses the achievement context + (if available) the passport viewer**; no schema
  changes. Add the sidebar item + route.
- Arabic + RTL; sonner; `CLAUDE.md`; `dataviz` for the chart.

## BACKEND

### 1) Controller — `Api/Student/DashboardController@index`

```php
public function index(\App\Domain\Journey\Services\StudentJourneyProgress $progress): JsonResponse
{
    $student = auth()->user();
    $tree    = $progress->build($student);              // phases/counts/earned/total_points

    // Activity log — approved graded steps, newest first (flatten the tree).
    $log = [];
    foreach ($tree['phases'] as $phase) {
        $steps = collect($phase['stations'])->flatMap(fn ($s) => $s['steps'])->concat($phase['activities'] ?? []);
        foreach ($steps as $step) {
            $sub = $step['submission'] ?? null;
            if ($sub && $sub['status'] === 'approved' && $sub['grade_awarded'] !== null) {
                $log[] = [
                    'step_id'         => $step['id'],
                    'title_ar'        => $step['title_ar'],
                    'grade_awarded'   => $sub['grade_awarded'],
                    'grade_upper'     => $step['grade_upper'],
                    'teacher_note_ar' => $sub['teacher_note_ar'] ?? null,
                    'approved_at'     => $sub['updated_at'] ?? null,  // or add approved_at to stepRow()
                ];
            }
        }
    }
    usort($log, fn ($a, $b) => strcmp($b['approved_at'] ?? '', $a['approved_at'] ?? ''));

    // Timeline — cumulative approved points by day (query approved submissions directly
    // for real approved_at; the tree doesn't carry it unless you add it to stepRow()).
    $journey = \App\Models\Journey::where('is_active', true)->first();
    $scoredIds = $journey ? \App\Models\Activity::where('journey_id', $journey->id)
        ->where('is_active', true)
        ->whereDoesntHave('phase', fn ($q) => $q->where('is_external', true))
        ->pluck('id') : collect();
    $daily = \App\Models\StepSubmission::where('student_id', $student->id)
        ->whereIn('step_id', $scoredIds)->where('status', 'approved')->whereNotNull('approved_at')
        ->get(['grade_awarded', 'approved_at'])
        ->groupBy(fn ($s) => $s->approved_at->format('Y-m-d'))
        ->map(fn ($g) => (int) $g->sum('grade_awarded'))->sortKeys();
    $cum = 0; $timeline = [];
    foreach ($daily as $date => $pts) { $cum += $pts; $timeline[] = ['date' => $date, 'points' => $cum]; }

    $teacher = \App\Models\TeacherStudent::where('student_id', $student->id)->with('teacher:id,name')->first();

    return $this->successResponse([
        'journey'    => $tree['journey'],
        'counts'     => $tree['counts'],                 // total / finished / awaiting / remaining
        'points'     => [
            'earned'     => $tree['earned'],
            'total'      => $tree['total_points'],
            'percentage' => $tree['total_points'] > 0 ? round($tree['earned'] / $tree['total_points'] * 100) : 0,
        ],
        'teacher'      => $teacher?->teacher ? ['id' => $teacher->teacher->id, 'name' => $teacher->teacher->name] : null,
        'activity_log' => array_slice($log, 0, 20),
        'timeline'     => $timeline,
    ]);
}
```
> If you want a precise `approved_at` in the activity log, add `'approved_at' => $submission->approved_at?->toISOString()`
> to `StudentJourneyProgress::stepRow()`'s submission array (it already carries `updated_at`). Small,
> backward‑compatible.

### 2) Route (student group)

```php
Route::get('dashboard', [\App\Http\Controllers\Api\Student\DashboardController::class, 'index']);
```

## FRONTEND

### 3) Service + encouragement helper

- `src/services/studentApiService.ts`: `dashboard: async () => wrap(await laravelGet('/student/dashboard'))`.
- `src/lib/encouragement.ts` (if not present): `encouragement(awarded, upper?) => string` — a short Arabic
  line from the ratio (`≥0.9` «أداء رائع! 🌟» … `<0.5` «بداية طيبة، واصل 🌱»). `teacher_note_ar` wins when present.

### 4) «الاحتفاءات» page — `src/pages/student/AchievementsPage.tsx`

`StudentLayout title="الاحتفاءات"`, `dir="rtl"`, one `studentApi.dashboard()` load + `useAchievement()`.
Sections (each a `Card`, with tasteful motion per `dataviz`/reduced‑motion):

1. **الجواز والبادج** (top): when `hasPassport`, a celebratory panel — the passport (reuse
   `StudentPassportViewer` if it exists, else the `coverImageUrl` + a **تحميل الجواز** button → `pdfUrl`),
   and when `hasBadge` the **badge image** + **تحميل البادج** (→ `badgeUrl`). Else an encouraging locked
   state («واصل رحلتك لتحصل على جواز المعرفة» + `motivationalMessage(...)`).
2. **تقدّمي** — a progress ring/bar from `points.percentage` + «{earned} / {total} نقطة» + the
   `motivationalMessage` line.
3. **أنشطتي المكتملة** — map `activity_log`: each row = `title_ar`, `grade_awarded / grade_upper` (a small
   score bar), and the message `= teacher_note_ar || encouragement(grade_awarded, grade_upper)` styled as
   an encouraging callout. Empty state «لم تُعتمد أنشطة بعد — ابدأ رحلتك!».

### 5) Sidebar link + route

- `StudentLayout.tsx` → `navSections`: add under «رحلتي» (or its own section) an item
  `{ icon: Sparkles /* or Trophy */, label: 'الاحتفاءات', path: '/achievements', tour: 'nav-achievements' }`.
- `App.tsx`: `<Route path="/achievements" element={<StudentRouteGuard><StudentAchievementsPage /></StudentRouteGuard>} />`
  + the import beside the other student pages.

### 6) Enriched dashboard — `src/pages/student/Dashboard.tsx`

Load `studentApi.dashboard()` (+ keep `useAchievement()` for passport/badge). Replace the three «—» tiles
and add:

- **Stat tiles:** «أنشطة الرحلة» = `counts.total`, «المكتملة» = `counts.finished`, «درجتي من 100» =
  `points.percentage`, «ميسّري» = `teacher?.name ?? '—'`. (Four tiles; keep the existing responsive grid.)
- **Passport/badge card:** keep the existing card but drive it from `useAchievement()` — when `hasPassport`
  show the passport (cover thumbnail + `PassportBadge` + **تحميل الجواز** → `pdfUrl`) and, when `hasBadge`,
  the **badge image** + **تحميل البادج**. Else the current «لم تحصل على الجواز بعد» state. (The big
  celebration is C2's job; this is the standing display.)
- **Progress chart:** a **points‑over‑days** area/line chart from `timeline` (`{date, points}` cumulative),
  per the `dataviz` skill — teal accent, RTL‑aware axis, легible in light/dark, graceful empty state
  («سيظهر تقدمك هنا بعد اعتماد أول نشاط»). Use recharts if available, else a compact inline SVG.
- **Activity log:** a «آخر الأنشطة المعتمدة» list from `activity_log` (title + `grade_awarded/grade_upper`
  + the encouraging message), linking each to `/journey/steps/{step_id}`.

## Tests

Backend Pest — `backend/tests/Feature/Student/DashboardTest.php`: a student with an approved graded step,
an assigned teacher → `GET /student/dashboard` returns `counts`, `points.percentage`, `teacher.name`, a
non‑empty `activity_log`, and a `timeline` with cumulative points. A non‑student → 403.

Frontend: `npm run build` clean; ESLint clean. Manual: dashboard tiles/chart/log populate; «الاحتفاءات»
shows passport/badge + completed activities with messages; empty states read gracefully for a new student.

## Definition of done

- [ ] `GET /student/dashboard` returns counts, points/percentage, teacher, activity_log, timeline;
      `php artisan test` green; `pint`/`analyze` clean.
- [ ] Dashboard shows activity counts, completed, grade/100, teacher name, a progress‑over‑days chart, and
      the passport/badge with download.
- [ ] «الاحتفاءات» sidebar link + page: passport/badge at top (view + download) and all completed
      activities with encouraging messages, points, and the motivation line.
- [ ] `npm run build` green.

## Constraints

1. One `GET /student/dashboard` aggregation reusing `StudentJourneyProgress`; no per‑tile calls, no N+1.
2. Passport/badge display reads `useAchievement()` (C1) — the big celebration stays in C2, not duplicated here.
3. `teacher_note_ar` shown verbatim when present; generated encouragement only as fallback.
4. Chart follows the `dataviz` skill; graceful empty states everywhere; reduced‑motion respected.
5. Arabic + RTL; sonner; `CLAUDE.md`.
