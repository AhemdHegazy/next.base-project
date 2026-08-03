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
use App\Mail\BadgeIssuedMail;
use App\Mail\PassportIssuedMail;
use App\Notifications\GenericNotification;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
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

        // Phase 2 steps are those with a station_id (not phase 3/4 steps).
        // External phases carry no stations today; the is_external guard keeps
        // this set in lock-step with JourneyOverviewController::phase2Steps().
        $phase2Steps = Activity::where('journey_id', $journey->id)
            ->whereNotNull('station_id')
            ->where('is_active', true)
            ->whereNotNull('grade_upper')
            ->where('grade_upper', '>', 0)
            ->whereDoesntHave('phase', fn ($q) => $q->where('is_external', true))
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

            // The journey is genuinely finished — tell the teacher, even if the
            // student falls short of the passport threshold below. Guarded by
            // isNotEmpty() so a journey with no actionable steps never reports
            // a "completion" nobody achieved.
            $this->notifyTeacherJourneyComplete($this->studentId);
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

        // Path/role the student chose in the compass (Part B). Fall back to the old
        // defaults so a journey without a compass path/role still issues cleanly.
        $chosenPathName = '';
        $chosenRoleName = 'مؤثر مهاري';

        if ($compassStep) {
            $compassSub = StepSubmission::where('step_id', $compassStep->id)
                ->where('student_id', $this->studentId)
                ->first();
            $chosenCategoryId = data_get($compassSub?->content_json, 'chosen_category_id');
            $chosenPathName   = data_get($compassSub?->content_json, 'chosen_path.name') ?: '';
            $chosenRoleName   = data_get($compassSub?->content_json, 'chosen_role.name') ?: 'مؤثر مهاري';
        }

        $topCategory = $chosenCategoryId
            ? Category::find((int) $chosenCategoryId)
            : app(TopCategoryResolver::class)->resolve($this->studentId)['top_category'];

        $fieldsJson = [
            'student_name' => $student->name,
            'school'       => $student->school?->name_ar ?? '',
            'city'         => $student->school?->area?->name_ar ?? $student->area?->name_ar ?? '',
            'domain'       => $topCategory?->name_ar ?? 'مهارات متكاملة',
            'future_path'  => $chosenPathName,
            'role'         => $chosenRoleName,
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

        $this->notifyStudentArtifacts($record, $hasBadge);
    }

    /**
     * Tell the student's teacher the journey is finished. Fires once: guarded by
     * an existence check on the notifications table, since no natural column
     * exists for this event.
     */
    private function notifyTeacherJourneyComplete(int $studentId): void
    {
        try {
            $student   = User::find($studentId);
            $teacherId = DB::table('teacher_student')->where('student_id', $studentId)->value('teacher_id');
            if (! $student || ! $teacherId) return;

            $already = DB::table('notifications')
                ->where('notifiable_id', $teacherId)
                ->where('notifiable_type', User::class)
                ->where('data->type', 'journey_complete')
                ->where('data->student_id', $studentId)
                ->exists();
            if ($already) return;

            User::find($teacherId)?->notify(new GenericNotification(
                type: 'journey_complete',
                title: 'إكمال الرحلة',
                description: 'أكمل الطالب '.$student->name.' الرحلة كاملة.',
                link: '/teacher/journey/students/'.$studentId,
                extra: ['student_id' => $studentId],
            ));
        } catch (\Throwable $e) {
            Log::warning('Journey-complete notification failed', ['student' => $studentId, 'e' => $e->getMessage()]);
        }
    }

    /**
     * Passport + badge alerts for the student. Each fires once, guarded by the
     * *_notified_at columns on the record. Best-effort: a mail/notify failure
     * must never fail the job — the record and PDF are the source of truth.
     */
    private function notifyStudentArtifacts(PassportRecord $record, bool $hasBadge): void
    {
        $student = $record->student ?: User::find($record->student_id);
        if (! $student) return;

        // Passport — once.
        if ($record->passport_notified_at === null) {
            try {
                $student->notify(new GenericNotification(
                    type: 'passport',
                    title: 'تم إصدار جواز المعرفة المهاري',
                    description: 'مبروك! أصبح جوازك المهاري جاهزاً.',
                    link: '/dashboard',
                    extra: ['passport_uuid' => $record->uuid],
                ));
                if (! empty($student->email)) {
                    Mail::to($student->email)->send(new PassportIssuedMail($record));
                }
                $record->forceFill(['passport_notified_at' => now()])->save();
            } catch (\Throwable $e) {
                Log::warning('Passport notification failed', ['student' => $student->id, 'e' => $e->getMessage()]);
            }
        }

        // Badge — once, only when earned.
        if ($hasBadge && $record->badge_notified_at === null) {
            try {
                $student->notify(new GenericNotification(
                    type: 'badge',
                    title: 'تم حصولك على بادج المعرفة بمهارات المستقبل',
                    description: 'أعلى وسام في الرحلة — بادج المعرفة بمهارات المستقبل 🏅',
                    link: '/dashboard',
                    extra: ['passport_uuid' => $record->uuid],
                ));
                if (! empty($student->email)) {
                    Mail::to($student->email)->send(new BadgeIssuedMail($record));
                }
                $record->forceFill(['badge_notified_at' => now()])->save();
            } catch (\Throwable $e) {
                Log::warning('Badge notification failed', ['student' => $student->id, 'e' => $e->getMessage()]);
            }
        }
    }
}