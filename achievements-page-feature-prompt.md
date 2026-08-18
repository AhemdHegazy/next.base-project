# Claude Code Prompt — "الاحتفاءات والإنجازات" student page (progress · passport/badge · grades · assessments · plans)

> Paste this whole document into Claude Code, running from the repo root
> (`D:\Projects\Devolopment\bis.socitiesskill`). Backend aggregation endpoint first, then the page,
> then verify. Apply the delight touches (tasteful motion / celebration) per your usual UI standard.
>
> Best run **after** P6 (`passport-badge-display`) so it can reuse the `PassportBadge` component and the
> `passportRecord` relation. Reuses existing journey/assessment/plan data — no schema changes.

---

## Goal

A new **student** page **«الاحتفاءات والإنجازات»** at `/achievements` that celebrates everything the
student has done in one place:

- **Overall progress** (points earned / total, phase completion).
- **Passports & badges** — the earned جواز المعرفة + شارة المؤثر (with download / share), or an
  encouraging "keep going" state when not yet earned.
- **Per‑activity grades with encouragement messages** — each graded step, its score, and the teacher's
  note (or a generated encouraging line).
- **Assessments** — completed assessments with their score, and a way to **view the answers & grades**.
- **Plans** — the student's skill‑plan data, viewable.
- Plus the extra sections proposed below (milestones timeline, strongest domain, community highlights).

## Data that already exists (verified — reuse, don't rebuild)

- Progress + per‑step grades: `App\Domain\Journey\Services\StudentJourneyProgress::build(User)` returns
  `phases → stations → steps` each with `submission.{status, grade_awarded, teacher_note_ar}` plus
  `earned` and `total_points`. (Frontend `src/components/journey/StudentJourneyProgress.tsx` already
  renders a version of this.)
- Passport/badge: `App\Models\PassportRecord` (+ the `User::passportRecord` relation from P6);
  `studentApi.passport.get()` → `GET /student/journey/passport`.
- Assessments: `AssessmentAttempt` (student's attempts with scores); full results already render at
  `/assessment/:attemptId/results` (`src/pages/student/AssessmentResultsPage.tsx`, endpoint
  `GET /student/attempts/{attempt}/results`) and history at `GET /student/my-assessments`.
- Plans: `App\Models\Plan` / `PlanSection` / `PlanWork` via `App\Domain\Journey\Services\SkillPlanLoader`;
  the skill‑plan step renders in `src/components/journey/steps/SkillPlanStep.tsx`.

## Scope decisions (don't re‑ask)

- **One aggregation endpoint `GET /student/achievements`** (new `Api/Student/AchievementController@index`)
  assembles the page payload server‑side from the services above — the page makes essentially one call
  (plus lazy per‑assessment results when the student expands one). Cleaner than 5 client calls.
- **Encouragement copy is generated on the client** from the score ratio (so it stays snappy and easy to
  tune); the teacher's own `teacher_note_ar` is shown verbatim when present and takes priority.
- **Assessment answers reuse the existing results page** — the achievements list links/expands to
  `/assessment/:attemptId/results` rather than re‑implementing answer rendering.
- New nav item in `StudentLayout` + route in `App.tsx`. All Arabic + RTL.

## BACKEND

### 1) Controller — `backend/app/Http/Controllers/Api/Student/AchievementController.php`

```php
<?php

namespace App\Http\Controllers\Api\Student;

use App\Domain\Journey\Services\StudentJourneyProgress;
use App\Http\Controllers\Controller;
use App\Http\Resources\PassportSummaryResource; // from P6
use App\Http\Traits\ApiResponse;
use App\Models\AssessmentAttempt;
use App\Models\Plan;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class AchievementController extends Controller
{
    use ApiResponse;

    public function index(Request $request, StudentJourneyProgress $progress): JsonResponse
    {
        $student = $request->user();

        // ── Progress + per-activity grades (flatten the phase tree to graded steps) ──
        $tree   = $progress->build($student);
        $grades = [];
        foreach ($tree['phases'] as $phase) {
            foreach ($phase['stations'] as $station) {
                foreach ($station['steps'] as $step) {
                    $sub = $step['submission'] ?? null;
                    if ($sub && $sub['status'] === 'approved' && $sub['grade_awarded'] !== null) {
                        $grades[] = [
                            'step_id'         => $step['id'],
                            'title_ar'        => $step['title_ar'],
                            'phase_title'     => $phase['title_ar'],
                            'station_title'   => $station['title_ar'],
                            'grade_awarded'   => $sub['grade_awarded'],
                            'grade_upper'     => $step['grade_upper'],
                            'teacher_note_ar' => $sub['teacher_note_ar'] ?? null,
                        ];
                    }
                }
            }
            foreach (($phase['activities'] ?? []) as $step) {
                $sub = $step['submission'] ?? null;
                if ($sub && $sub['status'] === 'approved' && $sub['grade_awarded'] !== null) {
                    $grades[] = [
                        'step_id' => $step['id'], 'title_ar' => $step['title_ar'],
                        'phase_title' => $phase['title_ar'], 'station_title' => null,
                        'grade_awarded' => $sub['grade_awarded'], 'grade_upper' => $step['grade_upper'],
                        'teacher_note_ar' => $sub['teacher_note_ar'] ?? null,
                    ];
                }
            }
        }

        // ── Assessments (completed attempts) ──
        $assessments = AssessmentAttempt::where('student_id', $student->id)
            ->whereNotNull('submitted_at')          // adjust to the real "completed" column/status
            ->with('assessment:id,title_ar,title')
            ->latest('submitted_at')->get()
            ->map(fn ($a) => [
                'attempt_id'   => $a->id,
                'title'        => $a->assessment?->title_ar ?? $a->assessment?->title ?? 'تقييم',
                'score'        => $a->score ?? $a->total_score ?? null,   // use the real score column
                'completed_at' => $a->submitted_at?->toISOString(),
            ]);

        // ── Plans (student's skill plans) ──
        $plans = Plan::where('student_id', $student->id)
            ->withCount(['sections', 'works'])       // adjust to the real relation names
            ->get(['id', 'step_id', 'title'])
            ->map(fn ($p) => [
                'id' => $p->id, 'step_id' => $p->step_id,
                'title' => $p->title ?? 'خطتي المهارية',
                'sections_count' => $p->sections_count ?? 0, 'works_count' => $p->works_count ?? 0,
            ]);

        $record = $student->passportRecord;

        return $this->successResponse([
            'progress'   => [
                'earned'       => $tree['earned'],
                'total_points' => $tree['total_points'],
                'percentage'   => $tree['total_points'] > 0 ? round($tree['earned'] / $tree['total_points'] * 100) : 0,
            ],
            'passport'      => $record ? new PassportSummaryResource($record) : null,
            'activity_grades' => $grades,
            'assessments'   => $assessments,
            'plans'         => $plans,
        ]);
    }
}
```

> **Adapt the column names** to the real schema while wiring: confirm `AssessmentAttempt`'s "completed"
> marker (`submitted_at`/`status`) and score column, and `Plan`'s relation names (`sections`/`works`)
> against the models before finalising. The structure is fixed; the column names may differ.

### 2) Route — `backend/routes/api.php` (student group)

```php
Route::get('achievements', [\App\Http\Controllers\Api\Student\AchievementController::class, 'index']);
```

## FRONTEND

### 1) API — `src/services/studentApiService.ts`

```ts
achievements: async () => wrap(await laravelGet('/student/achievements')),
```

### 2) Encouragement helper — `src/lib/encouragement.ts`

```ts
/** A short Arabic encouragement from a score ratio (0..1). teacher_note_ar, when present, wins. */
export function encouragement(awarded: number, upper?: number | null): string {
  const r = upper && upper > 0 ? awarded / upper : 1;
  if (r >= 0.9) return 'أداء رائع! استمر على هذا التميز 🌟';
  if (r >= 0.75) return 'عمل ممتاز، أنت على الطريق الصحيح 👏';
  if (r >= 0.5) return 'جهد جيد — خطوة أقرب نحو هدفك 💪';
  return 'بداية طيبة، واصل المحاولة وستتحسن 🌱';
}
```

### 3) Page — `src/pages/student/AchievementsPage.tsx`

Wrap in `StudentLayout title="الاحتفاءات والإنجازات"`, `dir="rtl"`, one `studentApi.achievements()` load
with a skeleton state. Sections (each a `Card`):

1. **بطاقة التقدم** — an animated progress ring/bar from `progress.percentage` + «{earned} / {total_points} نقطة».
   Reuse `journey-thresholds.ts` `motivationalMessage(earned,total,passport?,badge?)` for the sub‑line.
2. **الجواز والشارة** — if `passport?.has_passport`, a celebratory panel: `PassportBadge size="lg"` (from P6),
   a «تحميل الجواز» button → `passport.passport_url`, the badge image when `has_badge`, and a «مشاركة»
   button copying the public `passport_url`. Else an encouraging locked state («أكمل رحلتك لتحصل على جواز المعرفة»).
3. **درجات الأنشطة** — map `activity_grades`: each row shows `title_ar`, `grade_awarded / grade_upper`
   (a small `ScoreProgressBar` — the component already exists at `components/journey/ScoreProgressBar.tsx`),
   and the message = `teacher_note_ar || encouragement(grade_awarded, grade_upper)` styled as an
   encouraging callout.
4. **التقييمات** — map `assessments`: title + score + date, with a «عرض الإجابات والدرجات» button that
   navigates to `/assessment/${attempt_id}/results` (existing page renders full answers & grades).
5. **الخطط** — map `plans`: title + «{sections_count} أقسام · {works_count} أعمال», with a «عرض الخطة»
   link to the plan's step (`/journey/steps/${step_id}`) where `SkillPlanStep` renders it.

### 4) Nav + route

- `src/components/student/StudentLayout.tsx`: add a sidebar item «الاحتفاءات والإنجازات» → `/achievements`
  (a `Trophy`/`Sparkles` lucide icon), placed near «رحلتي».
- `src/App.tsx`: add
  `<Route path="/achievements" element={<StudentRouteGuard><StudentAchievementsPage /></StudentRouteGuard>} />`
  and the lazy/normal import beside the other student pages.

## "What else to show" — proposed additions (build these too)

You asked me to suggest what belongs on this page. Include:

- **شريط الإنجازات (milestones timeline):** a horizontal timeline of earned moments — first approved
  activity, each station completed, passport issued, badge earned — with dates. Turns the page into a story.
- **مجالك الأقوى (strongest domain):** surface the passport's `category`/`domain` (from `fields_json.domain`)
  with the domain icon — «مجالك الأقوى: {domain}».
- **إحصائيات سريعة (stat tiles):** activities approved, assessments completed, total points, current rank
  toward the next threshold (reuse `nextThreshold` from `journey-thresholds.ts`).
- **لمحات المجتمع (community highlights):** any pinned/nominated posts the student earned (from the
  nominations endpoint `GET /student/journey/nominations`) — a nice social proof section.
- **زر المشاركة (share):** share the public passport link; a subtle confetti burst on first view of a
  newly‑earned passport (reuse `lib/confetti.ts`; respect `prefers-reduced-motion`).

Keep additions additive and performant; don't block the core five sections on them.

## Tests

Backend Pest — `backend/tests/Feature/Student/AchievementsPageTest.php`: a student with an approved graded
step, a completed assessment attempt and a plan → `GET /api/student/achievements` returns `progress`,
a non‑empty `activity_grades`, `assessments`, `plans`, and `passport` (null when no record, the summary
shape when a record exists). Assert a non‑student is `403`.

Frontend: `npm run build` clean; ESLint clean.

## Definition of done

- [ ] `GET /student/achievements` returns the five sections; `php artisan test` green; `pint`/`analyze` clean.
- [ ] `npm run build` green.
- [ ] Manual: `/achievements` shows progress, the passport/badge (for a qualifying student), per‑activity
      grades with encouraging messages, completed assessments linking to their answers page, and the
      student's plans. The nav item and route work; empty states read gracefully for a new student.

## Constraints

1. Reuse existing services/pages (`StudentJourneyProgress`, `PassportSummaryResource`, the results page,
   `SkillPlanStep`, `ScoreProgressBar`, `journey-thresholds`, `PassportBadge`) — no schema changes.
2. One aggregation endpoint; verify real column/relation names before finalising the controller.
3. `teacher_note_ar` shown verbatim when present; generated encouragement only as a fallback.
4. Arabic + RTL; sonner toasts; motion respects `prefers-reduced-motion`.
