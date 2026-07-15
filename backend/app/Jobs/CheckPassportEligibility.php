<?php

namespace App\Jobs;

use App\Models\Activity;
use App\Models\Category;
use App\Models\Journey;
use App\Models\PassportRecord;
use App\Models\StepSubmission;
use App\Models\User;
use App\Domain\Passport\Services\PassportPdfService;
use App\Domain\Passport\Services\TopCategoryResolver;
use Illuminate\Support\Facades\Log;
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

        $passportThreshold = $journey->passport_threshold ?? PHP_INT_MAX;
        $badgeThreshold    = $journey->badge_threshold ?? PHP_INT_MAX;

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

        $totalEarned = (int) $submissions->sum('grade_awarded');

        // ── Completion gate ──────────────────────────────────────────────────────
        // The passport is only issued once the student has finished the journey's
        // last activity. Steps unlock sequentially, so "every actionable step in a
        // non-external phase is approved" is equivalent to reaching the last one.
        // Auto/view steps are excluded (the passport step itself is one of them —
        // requiring it would deadlock this job against its own output), and
        // external phases are skipped because they happened before the platform.
        $autoTypes = ['passport', 'badge', 'progress_report', 'nominations_view', 'final_report'];
        $actionableStepIds = Activity::where('journey_id', $journey->id)
            ->where('is_active', true)
            ->whereNotIn('type', $autoTypes)
            ->whereDoesntHave('phase', fn ($q) => $q->where('is_external', true))
            ->pluck('id');

        if ($actionableStepIds->isNotEmpty()) {
            $approvedActionable = StepSubmission::where('student_id', $this->studentId)
                ->whereIn('step_id', $actionableStepIds)
                ->where('status', 'approved')
                ->count();

            if ($approvedActionable < $actionableStepIds->count()) {
                return; // journey not finished yet → no passport
            }
        }

        // Absolute-point threshold: no percentage-based eligibility check.
        if ($totalEarned < $passportThreshold) return;

        $hasBadge = $totalEarned >= $badgeThreshold;

        $student = User::with(['school.area', 'area'])->find($this->studentId);
        if (!$student) return;

        // ── Passport domain ──────────────────────────────────────────────────────
        // The student earns the passport on the domain they chose in the compass
        // (Part B), not on the one the assessment measured as strongest. The
        // measured top category is only a fallback for journeys with no compass
        // step, or a compass the student never submitted.
        $compassStep = Activity::where('journey_id', $journey->id)->where('type', 'compass')->first();
        $chosenCategoryId = null;

        if ($compassStep) {
            $compassSub = StepSubmission::where('step_id', $compassStep->id)
                ->where('student_id', $this->studentId)
                ->first();
            $chosenCategoryId = data_get($compassSub?->content_json, 'chosen_category_id');
        }

        $topCategory = $chosenCategoryId
            ? Category::find((int) $chosenCategoryId)
            : app(TopCategoryResolver::class)->resolve($this->studentId)['top_category'];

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

        // Auto-approve badge step only when has_badge is true (otherwise leave untouched).
        if ($hasBadge) {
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
        }

        // Compute legacy score_percentage (kept for backward compatibility / UI).
        $totalPossible = $phase2Steps->sum('grade_upper');
        $scorePercentage = $totalPossible > 0
            ? round(($totalEarned / $totalPossible) * 100, 2)
            : 0;

        // Create or refresh passport record
        $existing = PassportRecord::where('student_id', $this->studentId)->first();
        $record = null;
        if ($existing) {
            $existing->update([
                'score_percentage'   => $scorePercentage,
                'total_score'        => $totalEarned,
                'has_badge'          => $hasBadge,
                'category_id'        => $topCategory?->id,
                'fields_json'        => $fieldsJson,
                'step_submission_id' => $submissionId ?? $existing->step_submission_id,
            ]);
            $record = $existing;
        } else {
            $record = PassportRecord::create([
                'student_id'         => $this->studentId,
                'step_submission_id' => $submissionId,
                'category_id'        => $topCategory?->id,
                'score_percentage'   => $scorePercentage,
                'total_score'        => $totalEarned,
                'has_badge'          => $hasBadge,
                'issued_at'          => now(),
                'fields_json'        => $fieldsJson,
            ]);
        }

        // Generate the PDF and resolve the badge image (don't fail the job if these error out).
        try {
            app(PassportPdfService::class)->resolveBadge($record);
            app(PassportPdfService::class)->generate($record);
        } catch (\Throwable $e) {
            Log::warning('Passport PDF/badge generation failed', [
                'student_id' => $this->studentId,
                'error'      => $e->getMessage(),
            ]);
        }
    }
}