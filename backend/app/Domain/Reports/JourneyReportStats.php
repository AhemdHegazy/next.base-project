<?php

namespace App\Domain\Reports;

use App\Domain\Passport\Services\PassportStats;
use App\Models\Activity;
use App\Models\Journey;
use App\Models\PassportRecord;
use App\Models\StepSubmission;
use Illuminate\Support\Collection;

/**
 * Shared journey analytics — the single definition of "counts", "distributions"
 * and per-domain passport stats over an arbitrary set of students, reused by the
 * teacher / manager / admin reports and the admin journey overview so every
 * surface breaks the same numbers down the same way.
 *
 * Scope is the caller's: pass the student ids in. `load()` bulk-fetches the
 * submissions + passports for that scope once; `counts()` / `distributions()`
 * then run over any subset in memory (so the admin overview can compute a row
 * per area/manager/teacher without re-querying).
 */
class JourneyReportStats
{
    private ?Journey $journey;
    /** @var Collection<int, Activity> */
    private Collection $phase2Steps;
    /** @var Collection<int, int> */
    private Collection $phase2StepIds;
    private int $stepsCount = 0;
    private int $totalPossible = 0;

    /** @var Collection<int, Collection<int, StepSubmission>> student_id => submissions */
    private Collection $subsByStudent;
    /** @var Collection<int, int> student_id => has_badge (present ⇒ holds a passport) */
    private Collection $passportByStudent;

    public function __construct()
    {
        $this->journey = Journey::where('is_active', true)->first();
        $this->subsByStudent = collect();
        $this->passportByStudent = collect();

        // The graded phase-2 step set — the same definition used across the app
        // (station steps, active, graded, non-external). See CheckPassportEligibility
        // and JourneyOverviewController::phase2Steps() which it is kept in sync with.
        $this->phase2Steps = $this->journey
            ? Activity::where('journey_id', $this->journey->id)
                ->whereNotNull('station_id')
                ->where('is_active', true)
                ->whereNotNull('grade_upper')
                ->where('grade_upper', '>', 0)
                ->whereDoesntHave('phase', fn ($q) => $q->where('is_external', true))
                ->get(['id', 'grade_upper'])
            : collect();

        $this->phase2StepIds = $this->phase2Steps->pluck('id');
        $this->stepsCount    = $this->phase2StepIds->count();
        $this->totalPossible = (int) $this->phase2Steps->sum('grade_upper');
    }

    public function hasJourney(): bool
    {
        return $this->journey !== null;
    }

    public function journey(): ?Journey
    {
        return $this->journey;
    }

    public function stepsCount(): int
    {
        return $this->stepsCount;
    }

    public function totalPossible(): int
    {
        return $this->totalPossible;
    }

    /**
     * Bulk-load submissions + passports for the scope. Call once with a superset
     * of every student id that counts()/distributions() will later be asked about.
     *
     * @param  Collection<int, int>  $studentIds
     */
    public function load(Collection $studentIds): self
    {
        $ids = $studentIds->map(fn ($i) => (int) $i)->unique()->values();

        $this->subsByStudent = $ids->isEmpty()
            ? collect()
            : StepSubmission::whereIn('student_id', $ids)
                ->whereIn('step_id', $this->phase2StepIds)
                ->get(['student_id', 'status', 'grade_awarded'])
                ->groupBy('student_id');

        $this->passportByStudent = $ids->isEmpty()
            ? collect()
            : PassportRecord::whereIn('student_id', $ids)->pluck('has_badge', 'student_id');

        return $this;
    }

    /**
     * The core per-scope counters (lifted verbatim from JourneyOverviewController).
     *
     * @param  Collection<int, int>  $studentIds
     * @return array{students:int,completed:int,passports:int,badges:int,approved:int,pending:int,earned:int,percentage:float}
     */
    public function counts(Collection $studentIds): array
    {
        $c = [
            'students' => 0, 'completed' => 0, 'passports' => 0, 'badges' => 0,
            'approved' => 0, 'pending' => 0, 'earned' => 0,
        ];

        foreach ($studentIds as $sid) {
            $sid = (int) $sid;
            $c['students']++;

            $subs     = $this->subsByStudent->get($sid, collect());
            $approved = $subs->where('status', 'approved');

            $c['approved'] += $approved->count();
            $c['pending']  += $subs->where('status', 'submitted')->count();
            $c['earned']   += (int) $approved->sum('grade_awarded');

            if ($this->stepsCount > 0 && $approved->count() >= $this->stepsCount) {
                $c['completed']++;
            }

            if ($this->passportByStudent->has($sid)) {
                $c['passports']++;
                if ($this->passportByStudent->get($sid)) {
                    $c['badges']++;
                }
            }
        }

        $denominator     = $this->totalPossible * max($c['students'], 1);
        $c['percentage'] = $denominator > 0 ? round(($c['earned'] / $denominator) * 100, 1) : 0;

        return $c;
    }

    /**
     * Headline summary derived from counts(): passport vs non, badge ratios.
     *
     * @param  Collection<int, int>  $studentIds
     */
    public function summary(Collection $studentIds): array
    {
        $c     = $this->counts($studentIds);
        $total = $c['students'];

        return [
            'total_students'        => $total,
            'passports'             => $c['passports'],
            'badges'                => $c['badges'],
            'completed'             => $c['completed'],
            'no_passport'           => max(0, $total - $c['passports']),
            'passport_pct'          => $total > 0 ? round($c['passports'] / $total * 100, 1) : 0,
            'badge_pct'             => $total > 0 ? round($c['badges'] / $total * 100, 1) : 0,
            'badge_of_passport_pct' => $c['passports'] > 0 ? round($c['badges'] / $c['passports'] * 100, 1) : 0,
        ];
    }

    /**
     * Student distributions for the histograms: activity-completion %, points %,
     * and a completed / in-progress / not-started breakdown.
     *
     * @param  Collection<int, int>  $studentIds
     */
    public function distributions(Collection $studentIds): array
    {
        $bands    = ['0-20', '20-40', '40-60', '60-80', '80-100'];
        $progress = array_fill(0, 5, 0);
        $points   = array_fill(0, 5, 0);
        $completed = ['مكتمل' => 0, 'قيد التقدم' => 0, 'لم يبدأ' => 0];

        foreach ($studentIds as $sid) {
            $sid  = (int) $sid;
            $subs = $this->subsByStudent->get($sid, collect());

            $approvedCount = $subs->where('status', 'approved')->count();
            $earned        = (int) $subs->where('status', 'approved')->sum('grade_awarded');

            $progressPct = $this->stepsCount > 0 ? ($approvedCount / $this->stepsCount) * 100 : 0;
            $pointsPct   = $this->totalPossible > 0 ? ($earned / $this->totalPossible) * 100 : 0;

            $progress[$this->band($progressPct)]++;
            $points[$this->band($pointsPct)]++;

            if ($this->stepsCount > 0 && $approvedCount >= $this->stepsCount) {
                $completed['مكتمل']++;
            } elseif ($approvedCount > 0) {
                $completed['قيد التقدم']++;
            } else {
                $completed['لم يبدأ']++;
            }
        }

        return [
            'progress'  => collect($bands)->map(fn ($b, $i) => ['bucket' => $b, 'count' => $progress[$i]])->all(),
            'points'    => collect($bands)->map(fn ($b, $i) => ['bucket' => $b, 'count' => $points[$i]])->all(),
            'completed' => collect($completed)->map(fn ($count, $label) => ['label' => $label, 'count' => $count])->values()->all(),
        ];
    }

    /** Per-skill-domain passport/badge counts for the scope (delegates to PassportStats). */
    public function byCategory(Collection $studentIds): array
    {
        return app(PassportStats::class)->byCategory($studentIds);
    }

    /**
     * One comparison row (a teacher / area / manager) for the comparison charts.
     *
     * @param  Collection<int, int>  $studentIds
     */
    public function comparisonRow(int $id, string $name, Collection $studentIds): array
    {
        $c = $this->counts($studentIds);

        return [
            'id'             => $id,
            'name'           => $name,
            'students'       => $c['students'],
            'passports'      => $c['passports'],
            'badges'         => $c['badges'],
            'completed'      => $c['completed'],
            'avg_percentage' => $c['percentage'],
        ];
    }

    /**
     * Per-student rows (name, completed-activity count, earned points) for the
     * per-student comparison bars.
     *
     * @param  Collection<int, mixed>  $students  models or arrays carrying id + name
     * @return array<int, array{id:int,name:string,completed_activities:int,points:int}>
     */
    public function perStudent(Collection $students): array
    {
        return $students->map(function ($s) {
            $sid  = (int) (is_array($s) ? $s['id'] : $s->id);
            $name = is_array($s) ? ($s['name'] ?? '') : ($s->name ?? '');

            $approved = $this->subsByStudent->get($sid, collect())->where('status', 'approved');

            return [
                'id'                   => $sid,
                'name'                 => $name,
                'completed_activities' => $approved->count(),
                'points'               => (int) $approved->sum('grade_awarded'),
            ];
        })->values()->all();
    }

    /** 0-based band index for a 0–100 percentage: [0-20),[20-40),[40-60),[60-80),[80-100]. */
    private function band(float $pct): int
    {
        if ($pct >= 100) {
            return 4;
        }
        if ($pct <= 0) {
            return 0;
        }

        return min(4, (int) floor($pct / 20));
    }
}
