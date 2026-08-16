<?php

namespace App\Http\Controllers\Api\Teacher;

use App\Domain\Journey\Compass\LegacyCompassAdapter;
use App\Domain\Journey\Services\AttendanceQueueResolver;
use App\Domain\Journey\Services\GuidedReadingCategoryLoader;
use App\Domain\Journey\Services\SkillPlanLoader;
use App\Domain\Notifications\NotificationMessages;
use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Jobs\CheckPassportEligibility;
use App\Models\Journey;
use App\Models\Plan;
use App\Models\StepSubmission;
use App\Models\User;
use App\Notifications\GenericNotification;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class SubmissionController extends Controller
{
    use ApiResponse;

    public function show(int $submissionId): JsonResponse
    {
        $teacher = auth()->user();
        $sub = StepSubmission::with(['student:id,name', 'step'])
            ->findOrFail($submissionId);

        abort_unless($teacher->students()->where('users.id', $sub->student_id)->exists(), 403);

        $contentJson = $sub->content_json;
        if ($sub->step?->type === 'guided_reading' && $contentJson) {
            $contentJson = app(GuidedReadingCategoryLoader::class)->enrichContent($contentJson, $sub->student_id, $sub->step);
        }

        // Read-time only: legacy compass rows would otherwise grade as blank.
        $contentJson = LegacyCompassAdapter::upcastFor($sub->step?->type, $contentJson);

        $readingCategories = $sub->step?->type === 'guided_reading'
            ? app(GuidedReadingCategoryLoader::class)->load($sub->student_id, $sub->step)
            : null;

        $planPayload = null;
        if ($sub->step?->type === 'skill_plan') {
            $payload = app(SkillPlanLoader::class)->load($sub->student_id, $sub->step);
            $planPayload = [
                'plan'               => $payload['plan'],
                'assessment_summary' => $payload['assessment_summary'],
                'plan_options'       => $payload['plan_options'],
            ];
        }

        return $this->successResponse([
            'submission' => [
                'id'              => $sub->id,
                'status'          => $sub->status,
                'content_json'    => $contentJson,
                'grade_awarded'   => $sub->grade_awarded,
                'teacher_note_ar' => $sub->teacher_note_ar,
                'approved_at'     => $sub->approved_at?->toISOString(),
                'updated_at'      => $sub->updated_at?->toISOString(),
            ],
            'student' => $sub->student ? ['id' => $sub->student->id, 'name' => $sub->student->name] : null,
            'step'    => $sub->step ? [
                'id'                 => $sub->step->id,
                'title_ar'           => $sub->step->title_ar,
                'type'               => $sub->step->type,
                'is_primary'         => $sub->step->is_primary,
                'grade_upper'        => $sub->step->grade_upper,
                'grade_lower'        => $sub->step->grade_lower,
                'criterion_upper_ar' => $sub->step->criterion_upper_ar,
                'criterion_lower_ar' => $sub->step->criterion_lower_ar,
                'config_json'        => $sub->step->config_json,
            ] : null,
            'reading_categories' => $readingCategories,
            'plan_payload'       => $planPayload,
        ]);
    }

    public function approve(Request $request, int $submissionId): JsonResponse
    {
        $teacher = auth()->user();
        $sub = StepSubmission::with('step')->findOrFail($submissionId);
        abort_unless($teacher->students()->where('users.id', $sub->student_id)->exists(), 403);

        $request->validate([
            'tier'    => 'nullable|in:upper,lower',
            'note_ar' => 'nullable|string|max:2000',
        ]);

        $tier = $sub->step->is_primary ? 'upper' : ($request->input('tier') ?? 'upper');
        abort_if(!$sub->step->is_primary && !in_array($tier, ['upper', 'lower'], true), 422, 'يجب اختيار مستوى الاعتماد');

        $grade = $tier === 'upper'
            ? $sub->step->grade_upper
            : $sub->step->grade_lower;

        $sub->update([
            'status'          => 'approved',
            'grade_awarded'   => $grade,
            'approved_by'     => $teacher->id,
            'approved_at'     => now(),
            'teacher_note_ar' => $request->note_ar,
        ]);

        CheckPassportEligibility::dispatch($sub->student_id);

        $this->notifyStudent($sub, new GenericNotification(
            ...NotificationMessages::activityApproved($sub->step->title_ar, $grade),
            type: 'activity',
            link: '/journey/steps/'.$sub->step_id,
        ), 'Approval notification failed');

        // Approving this step may leave the student stuck at an attendance step
        // (the next one to unlock) — one only the facilitator can clear.
        $this->notifyTeacherAttendanceDue($teacher, $sub);

        return $this->successResponse(['id' => $sub->id, 'status' => 'approved', 'grade_awarded' => $grade]);
    }

    public function revise(Request $request, int $submissionId): JsonResponse
    {
        $teacher = auth()->user();
        $sub = StepSubmission::with('step')->findOrFail($submissionId);
        abort_unless($teacher->students()->where('users.id', $sub->student_id)->exists(), 403);

        $request->validate(['note_ar' => 'required|string|max:2000']);

        $sub->update([
            'status'          => 'in_progress',
            'teacher_note_ar' => $request->note_ar,
        ]);

        $this->notifyStudent($sub, new GenericNotification(
            ...NotificationMessages::activityNeedsRevision($sub->step->title_ar, $request->note_ar),
            type: 'activity',
            link: '/journey/steps/'.$sub->step_id,
        ), 'Revise notification failed');

        return $this->successResponse(['id' => $sub->id, 'status' => 'in_progress']);
    }

    /**
     * Tell the student their submission was acted on. Best-effort: a notification
     * failure must never fail the approve/revise request the teacher just made.
     */
    private function notifyStudent(StepSubmission $sub, GenericNotification $notification, string $logMessage): void
    {
        try {
            User::find($sub->student_id)?->notify($notification);
        } catch (\Throwable $e) {
            Log::warning($logMessage, ['sub' => $sub->id, 'e' => $e->getMessage()]);
        }
    }

    /**
     * If this approval leaves the student's frontier on an attendance step, nudge
     * the facilitator that a roster is waiting. Fires once per (student, step),
     * guarded by a notifications-table lookup since no natural column records it.
     * Best-effort: never fails the approve request the teacher just made.
     */
    private function notifyTeacherAttendanceDue(User $teacher, StepSubmission $sub): void
    {
        try {
            $journey = Journey::where('is_active', true)->first();
            if (! $journey) {
                return;
            }

            $step = app(AttendanceQueueResolver::class)->frontierAttendance($journey, $sub->student_id);
            if (! $step) {
                return;
            }

            $already = DB::table('notifications')
                ->where('notifiable_id', $teacher->id)
                ->where('notifiable_type', User::class)
                ->where('data->type', 'attendance_due')
                ->where('data->student_id', $sub->student_id)
                ->where('data->step_id', $step->id)
                ->exists();
            if ($already) {
                return;
            }

            $studentName = User::find($sub->student_id)?->name;

            $teacher->notify(new GenericNotification(
                // The student became due the moment this approval landed, so the
                // approval timestamp is the date the facilitator cares about.
                ...NotificationMessages::attendanceDue($studentName, $step->title_ar, $sub->approved_at),
                type: 'attendance_due',
                link: '/teacher/journey/steps/'.$step->id.'/attendance',
                extra: ['student_id' => $sub->student_id, 'step_id' => $step->id],
            ));
        } catch (\Throwable $e) {
            Log::warning('Attendance-due notification failed', ['sub' => $sub->id, 'e' => $e->getMessage()]);
        }
    }
}
