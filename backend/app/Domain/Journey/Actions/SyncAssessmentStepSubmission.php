<?php

namespace App\Domain\Journey\Actions;

use App\Models\Activity;
use App\Models\AssessmentAttempt;
use App\Models\Journey;
use App\Models\StepSubmission;

class SyncAssessmentStepSubmission
{
    public function execute(AssessmentAttempt $attempt): ?StepSubmission
    {
        $step = self::findStepForAssessment($attempt->assessment_id);

        if (! $step) {
            return null;
        }

        return $this->applySync($step, $attempt);
    }

    /** Sync journey step submission when viewing a specific assessment activity. */
    public function syncForStep(Activity $step, int $studentId): ?StepSubmission
    {
        if (! in_array($step->type, ['assessment', 'assessment_pre', 'assessment_post'], true)) {
            return null;
        }

        $assessmentId = (int) ($step->config_json['assessment_id'] ?? 0);
        if (! $assessmentId) {
            return null;
        }

        $attempt = AssessmentAttempt::where('student_id', $studentId)
            ->where('assessment_id', $assessmentId)
            ->where('status', 'completed')
            ->latest()
            ->first();

        if (! $attempt) {
            return null;
        }

        return $this->applySync($step, $attempt);
    }

    private function applySync(Activity $step, AssessmentAttempt $attempt): ?StepSubmission
    {
        $submission = StepSubmission::firstOrCreate(
            ['step_id' => $step->id, 'student_id' => $attempt->student_id],
            ['status' => 'not_started']
        );

        if ($submission->status === 'approved') {
            return $submission;
        }

        $contentJson = ['attempt_id' => $attempt->id];
        $automated   = $step->approval_indicator === 'automated';

        if ($automated) {
            $submission->update([
                'content_json'  => $contentJson,
                'status'        => 'approved',
                'grade_awarded' => $step->grade_upper,
                'approved_at'   => now(),
            ]);
        } else {
            $submission->update([
                'content_json' => $contentJson,
                'status'       => 'submitted',
            ]);
        }

        return $submission->fresh();
    }

    public static function isPostAssessmentStep(Activity $step): bool
    {
        if ($step->type === 'assessment_post') {
            return true;
        }

        return $step->type === 'assessment'
            && ($step->config_json['assessment_type'] ?? null) === 'post';
    }

    public static function isLinkedToActiveJourney(int $assessmentId): bool
    {
        return self::findStepForAssessment($assessmentId) !== null;
    }

    public static function findStepForAssessment(int $assessmentId): ?Activity
    {
        $journey = Journey::where('is_active', true)->first();
        if (! $journey) {
            return null;
        }

        return Activity::query()
            ->where('journey_id', $journey->id)
            ->whereIn('type', ['assessment', 'assessment_pre', 'assessment_post'])
            ->where('is_active', true)
            ->where(function ($q) use ($assessmentId) {
                $q->where('config_json->assessment_id', $assessmentId)
                  ->orWhere('config_json->assessment_id', (string) $assessmentId);
            })
            ->whereHas('phase', fn ($q) => $q->where('is_external', false))
            ->first();
    }
}
