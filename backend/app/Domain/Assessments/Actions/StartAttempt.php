<?php

namespace App\Domain\Assessments\Actions;

use App\Models\Assign;
use App\Models\Assessment;
use App\Models\AssessmentAttempt;
use App\Models\User;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Support\Facades\Response;

class StartAttempt
{
    public function execute(User $student, Assign $assign): AssessmentAttempt
    {
        // No in-progress attempt allowed for same assessment
        if (AssessmentAttempt::where([
            'student_id'    => $student->id,
            'assessment_id' => $assign->assessment_id,
            'status'        => 'in_progress',
        ])->exists()) {
            throw new HttpResponseException(
                Response::json(['success' => false, 'error' => ['message' => 'لديك اختبار قيد التقدم بالفعل']], 409)
            );
        }

        // Assign must be active and within date window
        $now = now();
        if (
            ! $assign->is_active ||
            ($assign->starts_at !== null && $assign->starts_at->gt($now)) ||
            ($assign->ends_at   !== null && $assign->ends_at->lt($now))
        ) {
            throw new HttpResponseException(
                Response::json(['success' => false, 'error' => ['message' => 'الاختبار غير متاح حالياً']], 422)
            );
        }

        // Student must belong to the assignable (department or school)
        $this->authorizeAssign($student, $assign);

        return AssessmentAttempt::create([
            'student_id'    => $student->id,
            'assessment_id' => $assign->assessment_id,
            'assign_id'     => $assign->id,
            'started_at'    => $now,
            'status'        => 'in_progress',
        ]);
    }

    /**
     * Start an attempt for a journey-linked assessment (no Assign required).
     */
    public function executeForJourney(User $student, Assessment $assessment): AssessmentAttempt
    {
        if (AssessmentAttempt::where([
            'student_id'    => $student->id,
            'assessment_id' => $assessment->id,
            'status'        => 'in_progress',
        ])->exists()) {
            throw new HttpResponseException(
                Response::json(['success' => false, 'error' => ['message' => 'لديك اختبار قيد التقدم بالفعل']], 409)
            );
        }

        return AssessmentAttempt::create([
            'student_id'    => $student->id,
            'assessment_id' => $assessment->id,
            'assign_id'     => null,
            'started_at'    => now(),
            'status'        => 'in_progress',
        ]);
    }

    private function authorizeAssign(User $student, Assign $assign): void
    {
        $matches = match ($assign->assignable_type) {
            'App\\Models\\Department' => $student->department_id === $assign->assignable_id,
            'App\\Models\\School'     => $student->school_id    === $assign->assignable_id,
            default                  => false,
        };

        if (! $matches) {
            throw new HttpResponseException(
                Response::json(['success' => false, 'error' => ['message' => 'غير مصرح لك بهذا الاختبار']], 403)
            );
        }
    }
}
