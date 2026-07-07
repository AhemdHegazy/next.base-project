<?php

namespace App\Jobs;

use App\Models\Activity;
use App\Models\AssessmentAttempt;
use App\Models\AttemptCategoryScore;
use App\Models\Journey;
use App\Models\PassportRecord;
use App\Models\StepSubmission;
use App\Models\User;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;

class CheckPassportEligibility implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public function __construct(public readonly int $studentId) {}

    public function handle(): void
    {
        $journey = Journey::where('is_active', true)->first();
        if (!$journey) return;

        // Phase 2 steps are those with a station_id (not phase 3/4 steps)
        $phase2Steps = Activity::where('journey_id', $journey->id)
            ->whereNotNull('station_id')
            ->where('is_active', true)
            ->whereNotNull('grade_upper')
            ->where('grade_upper', '>', 0)
            ->get();

        if ($phase2Steps->isEmpty()) return;

        $stepIds = $phase2Steps->pluck('id');
        $submissions = StepSubmission::where('student_id', $this->studentId)
            ->whereIn('step_id', $stepIds)
            ->where('status', 'approved')
            ->get();

        $totalPossible = $phase2Steps->sum('grade_upper');
        $totalEarned   = $submissions->sum('grade_awarded');

        if ($totalPossible === 0) return;

        $scorePercentage = round(($totalEarned / $totalPossible) * 100, 2);

        // Require at least 50% to earn a passport
        if ($scorePercentage < 50) return;

        $student    = User::with(['school.area', 'area'])->find($this->studentId);
        if (!$student) return;

        $topCategory = $this->findTopCategory($journey);

        $fieldsJson = [
            'student_name' => $student->name,
            'school'       => $student->school?->name ?? '',
            'city'         => $student->school?->area?->name ?? $student->area?->name ?? '',
            'domain'       => $topCategory?->name_ar ?? 'مهارات متكاملة',
            'future_path'  => '',
            'role'         => 'مؤثر مهاري',
        ];

        // Ensure passport step submission exists and is approved
        $passportStep = Activity::where('journey_id', $journey->id)
            ->where('type', 'passport')
            ->first();

        $submissionId = null;
        if ($passportStep) {
            $sub = StepSubmission::firstOrCreate(
                ['step_id' => $passportStep->id, 'student_id' => $this->studentId],
                ['status' => 'not_started']
            );
            if ($sub->status !== 'approved') {
                $sub->update(['status' => 'approved', 'approved_at' => now()]);
            }
            $submissionId = $sub->id;
        }

        // Also auto-approve badge step
        $badgeStep = Activity::where('journey_id', $journey->id)->where('type', 'badge')->first();
        if ($badgeStep) {
            $badgeSub = StepSubmission::firstOrCreate(
                ['step_id' => $badgeStep->id, 'student_id' => $this->studentId],
                ['status' => 'not_started']
            );
            if ($badgeSub->status !== 'approved') {
                $badgeSub->update(['status' => 'approved', 'approved_at' => now()]);
            }
        }

        // Create or refresh passport record
        $existing = PassportRecord::where('student_id', $this->studentId)->first();
        if ($existing) {
            $existing->update([
                'score_percentage'   => $scorePercentage,
                'category_id'        => $topCategory?->id,
                'fields_json'        => $fieldsJson,
                'step_submission_id' => $submissionId ?? $existing->step_submission_id,
            ]);
        } else {
            PassportRecord::create([
                'student_id'         => $this->studentId,
                'step_submission_id' => $submissionId,
                'category_id'        => $topCategory?->id,
                'score_percentage'   => $scorePercentage,
                'issued_at'          => now(),
                'fields_json'        => $fieldsJson,
            ]);
        }
    }

    private function findTopCategory(Journey $journey): ?object
    {
        // Try post-assessment first, fall back to pre
        foreach (['post', 'pre'] as $type) {
            $step = Activity::where('journey_id', $journey->id)
                ->where('type', 'assessment')
                ->whereJsonContains('config_json->assessment_type', $type)
                ->first();

            if (!$step || empty($step->config_json['assessment_id'])) continue;

            $attempt = AssessmentAttempt::where('student_id', $this->studentId)
                ->where('assessment_id', $step->config_json['assessment_id'])
                ->where('status', 'completed')
                ->latest()
                ->first();

            if (!$attempt) continue;

            return AttemptCategoryScore::where('attempt_id', $attempt->id)
                ->orderByDesc('score_percentage')
                ->with('category')
                ->first()?->category;
        }

        return null;
    }
}
