<?php

namespace App\Domain\Journey\Services;

use App\Domain\Journey\Compass\LegacyCompassAdapter;
use App\Models\Activity;
use App\Models\Journey;
use App\Models\StepSubmission;
use App\Models\User;
use Illuminate\Support\Collection;

/**
 * Builds one student's phases → stations → steps progress payload for the
 * active journey. Shared by the teacher grading view and the admin overview.
 */
class StudentJourneyProgress
{
    /** @return array<string, mixed> */
    public function build(User $student): array
    {
        $journey = Journey::where('is_active', true)
            ->with([
                'phases' => fn ($q) => $q
                    ->where('is_external', false)
                    ->orderBy('order')
                    ->with([
                        'stations' => fn ($q) => $q->orderBy('order')->with([
                            'steps' => fn ($q) => $q->where('is_active', true)->orderBy('order'),
                        ]),
                        'activities' => fn ($q) => $q->where('is_active', true)->orderBy('order'),
                    ]),
            ])
            ->first();

        $studentRow = ['id' => $student->id, 'name' => $student->name];

        if (! $journey) {
            return [
                'student'      => $studentRow,
                'journey'      => null,
                'phases'       => [],
                'earned'       => 0,
                'total_points' => 0,
                'counts'       => ['total' => 0, 'finished' => 0, 'awaiting' => 0, 'remaining' => 0],
            ];
        }

        $scoredStepIds = Activity::where('journey_id', $journey->id)
            ->where('is_active', true)
            ->whereDoesntHave('phase', fn ($q) => $q->where('is_external', true))
            ->pluck('id');

        $subs = StepSubmission::where('student_id', $student->id)
            ->whereIn('step_id', $scoredStepIds)
            ->get()
            ->keyBy('step_id');

        $phases = $journey->phases->map(function ($phase) use ($subs, $student) {
            $stations = $phase->stations->map(function ($station) use ($subs, $student) {
                $steps = $station->steps->map(fn ($step) => $this->stepRow($step, $subs, $student->id));

                return [
                    'id'             => $station->id,
                    'title_ar'       => $station->title_ar,
                    'title_en'       => $station->title_en,
                    'order'          => $station->order,
                    'duration_hours' => $station->duration_hours,
                    'steps'          => $steps,
                    'counts'         => $this->countSteps($steps),
                ];
            });

            $activities = $phase->activities->map(fn ($step) => $this->stepRow($step, $subs, $student->id));

            // Station steps and phase activities are disjoint sets: a phase's
            // activities() relation is scoped to whereNull('station_id').
            $phaseSteps = $stations->flatMap(fn ($station) => $station['steps'])->concat($activities);

            return [
                'id'             => $phase->id,
                'title_ar'       => $phase->title_ar,
                'title_en'       => $phase->title_en,
                'order'          => $phase->order,
                'duration_hours' => $phase->duration_hours,
                'stations'       => $stations,
                'activities'     => $activities,
                'counts'         => $this->countSteps($phaseSteps),
            ];
        });

        $totalPoints = (int) Activity::whereIn('id', $scoredStepIds)
            ->whereNotNull('grade_upper')
            ->sum('grade_upper');

        return [
            'student'      => $studentRow,
            'journey'      => ['id' => $journey->id, 'title_ar' => $journey->title_ar],
            'phases'       => $phases,
            'earned'       => (int) $subs->where('status', 'approved')->sum('grade_awarded'),
            'total_points' => $totalPoints,
            // Aggregated from the built tree (never from $scoredStepIds, which
            // also admits activities with a null phase_id that never surface
            // in $phases) so top level always equals the sum of the phases.
            'counts'       => [
                'total'     => (int) $phases->sum(fn ($phase) => $phase['counts']['total']),
                'finished'  => (int) $phases->sum(fn ($phase) => $phase['counts']['finished']),
                'awaiting'  => (int) $phases->sum(fn ($phase) => $phase['counts']['awaiting']),
                'remaining' => (int) $phases->sum(fn ($phase) => $phase['counts']['remaining']),
            ],
        ];
    }

    /**
     * Finished = approved, awaiting = submitted, remaining = everything else
     * (in_progress, not_started, or no submission row at all).
     *
     * @param  iterable<array<string, mixed>>  $steps  step rows produced by stepRow()
     * @return array<string, int>
     */
    private function countSteps(iterable $steps): array
    {
        $total = 0;
        $finished = 0;
        $awaiting = 0;

        foreach ($steps as $step) {
            $total++;
            $status = $step['submission']['status'] ?? 'not_started';

            if ($status === 'approved') {
                $finished++;
            } elseif ($status === 'submitted') {
                $awaiting++;
            }
        }

        return [
            'total'     => $total,
            'finished'  => $finished,
            'awaiting'  => $awaiting,
            'remaining' => $total - $finished,
        ];
    }

    /**
     * @param  Collection<int, StepSubmission>  $subs  keyed by step_id
     * @return array<string, mixed>
     */
    private function stepRow(Activity $step, Collection $subs, int $studentId): array
    {
        $submission  = $subs->has($step->id) ? $subs[$step->id] : null;
        $contentJson = $submission?->content_json;

        if ($step->type === 'guided_reading' && $contentJson) {
            $contentJson = app(GuidedReadingCategoryLoader::class)->enrichContent($contentJson, $studentId, $step);
        }

        // Read-time only: legacy compass rows would otherwise appear blank in the
        // facilitator and admin progress trees. `$step` is already loaded here.
        $contentJson = LegacyCompassAdapter::upcastFor($step->type, $contentJson);

        $row = [
            'id'                 => $step->id,
            'title_ar'           => $step->title_ar,
            'type'               => $step->type,
            'order'              => $step->order,
            'is_primary'         => $step->is_primary,
            'grade_upper'        => $step->grade_upper,
            'grade_lower'        => $step->grade_lower,
            'approval_indicator' => $step->approval_indicator,
            'criterion_upper_ar' => $step->criterion_upper_ar,
            'criterion_lower_ar' => $step->criterion_lower_ar,
            'submission'         => $submission ? [
                'id'              => $submission->id,
                'status'          => $submission->status,
                'grade_awarded'   => $submission->grade_awarded,
                'content_json'    => $contentJson,
                'teacher_note_ar' => $submission->teacher_note_ar,
                'updated_at'      => $submission->updated_at?->toISOString(),
            ] : null,
        ];

        if ($step->type === 'guided_reading') {
            $row['reading_categories'] = app(GuidedReadingCategoryLoader::class)->load($studentId, $step);
        }

        return $row;
    }
}
