# Claude Code Prompt — Teacher: finished ("flinched") & remaining counts per station and per activity

> Paste this whole document into Claude Code, running from the repo root
> (`D:\Projects\Devolopment\bis.socitiesskill`). Small backend enrichment first (so counts are
> authoritative + testable), then a new component, then verify.
>
> Reuses the existing student‑journey progress payload. No schema changes.

---

## Goal

In the teacher's view of a student's journey, show at a glance — **for each station** and **for each
activity** — how many items are **finished** vs **remaining**, in a dedicated new component.

> "flinched count" in the request = **finished / completed count** (an approved activity). This prompt
> uses «مكتمل» (finished) and «متبقٍ» (remaining), and also surfaces «بانتظار الاعتماد» (awaiting approval),
> which teachers care about.

## What exists (verified)

- `backend/app/Domain/Journey/Services/StudentJourneyProgress.php` → `build(User $student)` returns the
  active journey as `phases → stations → steps`, each step carrying `submission.{status, grade_awarded}`.
  `status` ∈ `not_started | in_progress | submitted | approved`. Shared by the teacher grading view and
  the admin overview.
- Teacher endpoint `GET /teacher/journey/students/{student}` (`Api/Teacher/JourneyController@studentDetail`)
  returns this tree; the page `src/pages/teacher/journey/StudentJourneyDetail.tsx` renders it.

## Scope decisions (don't re‑ask)

- **Compute the counts in `StudentJourneyProgress::build`** (authoritative + unit‑testable + instantly
  reusable by admin/manager), adding a `counts` object to each **station** and each **phase**, plus a
  top‑level `counts` for the whole journey. Finished = `status === 'approved'`.
- **A new React component `StationProgressCounts`** renders the summary (top card + per‑station counts +
  per‑activity status chips). Drop it into the teacher's `StudentJourneyDetail` page.
- Additive only — don't change the existing tree fields the page already reads. Arabic + RTL.

## BACKEND

### 1) Add counts to `StudentJourneyProgress::build`

Define a tiny helper and attach counts at three levels. A **step counts** as finished when its submission
`status === 'approved'`; awaiting when `submitted`; remaining otherwise (incl. no submission).

```php
/** @param iterable<array<string,mixed>> $steps step rows produced by stepRow() */
private function countSteps(iterable $steps): array
{
    $total = 0; $finished = 0; $awaiting = 0;
    foreach ($steps as $s) {
        $total++;
        $st = $s['submission']['status'] ?? 'not_started';
        if ($st === 'approved') $finished++;
        elseif ($st === 'submitted') $awaiting++;
    }
    return [
        'total'     => $total,
        'finished'  => $finished,
        'awaiting'  => $awaiting,
        'remaining' => $total - $finished,
    ];
}
```

Then, when building each station, phase and the whole tree, attach it. In the `$phases = ...->map(...)`
builder, after computing a station's `steps`, add `'counts' => $this->countSteps($stationSteps)`; for the
phase, sum its stations' steps + its own `activities` (`'counts' => $this->countSteps($allPhaseSteps)`);
and add a top‑level `'counts'` over every scored step. Concretely, collect the step rows into locals as
you map so you can both embed them and count them, e.g.:

```php
'stations' => $phase->stations->map(function ($station) use ($subs, $student) {
    $steps = $station->steps->map(fn ($step) => $this->stepRow($step, $subs, $student->id));
    return [
        'id' => $station->id, 'title_ar' => $station->title_ar, 'title_en' => $station->title_en,
        'order' => $station->order, 'duration_hours' => $station->duration_hours,
        'steps'  => $steps,
        'counts' => $this->countSteps($steps),   // ← new
    ];
}),
```

Add `'counts'` to each phase (over its stations' steps + `activities`) and a top‑level `'counts'` in the
returned array. Keep `earned` / `total_points` as they are.

### 2) (No new route.) The teacher/admin endpoints already return `build(...)`, so counts flow through.

## FRONTEND

### 1) Component — `src/components/teacher/StationProgressCounts.tsx`

```tsx
import { CheckCircle2, Clock, Circle } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

interface Counts { total: number; finished: number; awaiting: number; remaining: number; }
interface StepRow { id: number; title_ar: string; submission?: { status?: string } | null; }
interface Station { id: number; title_ar: string; counts?: Counts; steps: StepRow[]; }
interface Phase { id: number; title_ar: string; counts?: Counts; stations: Station[]; activities?: StepRow[]; }

const chip = (n: number, label: string, tone: string) => (
  <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium', tone)}>
    <span dir="ltr">{n}</span> {label}
  </span>
);

function CountRow({ counts }: { counts?: Counts }) {
  if (!counts) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {chip(counts.finished, 'مكتمل', 'bg-emerald-50 text-emerald-700')}
      {counts.awaiting > 0 && chip(counts.awaiting, 'بانتظار الاعتماد', 'bg-amber-50 text-amber-700')}
      {chip(counts.remaining, 'متبقٍ', 'bg-slate-100 text-slate-600')}
    </div>
  );
}

const stepIcon = (status?: string) =>
  status === 'approved' ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
  : status === 'submitted' ? <Clock className="h-3.5 w-3.5 text-amber-600" />
  : <Circle className="h-3.5 w-3.5 text-slate-300" />;

export function StationProgressCounts({ phases, total }: { phases: Phase[]; total?: Counts }) {
  return (
    <Card dir="rtl" className="p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-sm">تقدّم المحطات والأنشطة</h3>
        <CountRow counts={total} />
      </div>

      <div className="space-y-3">
        {phases.map((phase) => (
          <div key={phase.id} className="rounded-lg border p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">{phase.title_ar}</span>
              <CountRow counts={phase.counts} />
            </div>

            {phase.stations.map((st) => (
              <div key={st.id} className="pr-3 border-r-2 border-muted space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground pt-2">{st.title_ar}</span>
                  <CountRow counts={st.counts} />
                </div>
                {/* per-activity status */}
                <ul className="flex flex-wrap gap-x-3 gap-y-1">
                  {st.steps.map((step) => (
                    <li key={step.id} className="inline-flex items-center gap-1 text-xs">
                      {stepIcon(step.submission?.status)}
                      <span className="text-muted-foreground">{step.title_ar}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        ))}
      </div>
    </Card>
  );
}
```

### 2) Wire it into `src/pages/teacher/journey/StudentJourneyDetail.tsx`

The page already fetches the student tree (`phases`, and now `counts`). Import and render the component
near the top of the detail (above or beside the existing station/step rendering):

```tsx
import { StationProgressCounts } from '@/components/teacher/StationProgressCounts';
// ...
<StationProgressCounts phases={data.phases} total={data.counts} />
```

Match the actual variable holding the payload (e.g. `data`, `journey`, `detail`) and the field names
(`phases`, `counts`) as returned by the teacher endpoint. If the page's types are declared inline, extend
them with the additive `counts` field.

## Tests

Backend Pest — `backend/tests/Feature/StudentJourneyCountsTest.php` (or extend an existing journey test):
build a student with a station of 3 steps, approve 1 and submit 1 → `StudentJourneyProgress::build($student)`
returns that station's `counts` = `{ total:3, finished:1, awaiting:1, remaining:2 }`, and the top‑level
`counts` aggregates correctly. (Reuse whatever journey/step factory the existing tests use.)

Frontend: `npm run build` clean; ESLint clean.

## Definition of done

- [ ] `build(...)` returns `counts` at station, phase and top level; `php artisan test` green; `pint`/`analyze` clean.
- [ ] `npm run build` green.
- [ ] Manual: open a student in the teacher journey view → the new «تقدّم المحطات والأنشطة» card shows
      finished / awaiting / remaining per station and per phase, and a status icon per activity; counts
      match the actual submission statuses.

## Constraints

1. Counts computed once in `StudentJourneyProgress::build` (authoritative), consumed by the component.
2. Additive to the payload — don't change fields the page already renders.
3. Finished = `approved`; also expose `awaiting` (`submitted`) and `remaining`.
4. New standalone component; Arabic + RTL; reuse shadcn `Card` + lucide.
