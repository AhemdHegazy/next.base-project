<?php

namespace App\Domain\Journey\Services;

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

        $phases = $journey->phases->map(fn ($phase) => [
            'id'             => $phase->id,
            'title_ar'       => $phase->title_ar,
            'title_en'       => $phase->title_en,
            'order'          => $phase->order,
            'duration_hours' => $phase->duration_hours,
            'stations'       => $phase->stations->map(fn ($station) => [
                'id'             => $station->id,
                'title_ar'       => $station->title_ar,
                'title_en'       => $station->title_en,
                'order'          => $station->order,
                'duration_hours' => $station->duration_hours,
                'steps'          => $station->steps->map(fn ($step) => $this->stepRow($step, $subs, $student->id)),
            ]),
            'activities' => $phase->activities->map(fn ($step) => $this->stepRow($step, $subs, $student->id)),
        ]);

        $totalPoints = (int) Activity::whereIn('id', $scoredStepIds)
            ->whereNotNull('grade_upper')
            ->sum('grade_upper');

        return [
            'student'      => $studentRow,
            'journey'      => ['id' => $journey->id, 'title_ar' => $journey->title_ar],
            'phases'       => $phases,
            'earned'       => (int) $subs->where('status', 'approved')->sum('grade_awarded'),
            'total_points' => $totalPoints,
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
