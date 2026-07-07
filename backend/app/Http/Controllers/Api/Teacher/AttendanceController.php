<?php

namespace App\Http\Controllers\Api\Teacher;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\Activity;
use App\Models\StepSubmission;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AttendanceController extends Controller
{
    use ApiResponse;

    /**
     * GET /teacher/journey/steps/{step}/attendance
     * Returns all students with their current attendance submission status.
     */
    public function index(int $stepId): JsonResponse
    {
        $teacher = auth()->user();
        $step = Activity::findOrFail($stepId);
        abort_unless($step->type === 'attendance', 422);

        $students = $teacher->students()->get(['users.id', 'name', 'email']);
        $studentIds = $students->pluck('id');

        $subs = StepSubmission::where('step_id', $step->id)
            ->whereIn('student_id', $studentIds)
            ->get()
            ->keyBy('student_id');

        $rows = $students->map(fn ($s) => [
            'student_id'   => $s->id,
            'name'         => $s->name,
            'status'       => $subs->get($s->id)?->status ?? 'not_started',
            'grade_awarded'=> $subs->get($s->id)?->grade_awarded,
        ]);

        return $this->successResponse([
            'step'     => ['id' => $step->id, 'title_ar' => $step->title_ar, 'grade_upper' => $step->grade_upper],
            'students' => $rows,
        ]);
    }

    /**
     * POST /teacher/journey/steps/{step}/attendance
     * Bulk-save attendance: present students get approved, absent stay not_started.
     */
    public function store(Request $request, int $stepId): JsonResponse
    {
        $teacher = auth()->user();
        $step = Activity::findOrFail($stepId);
        abort_unless($step->type === 'attendance', 422);

        $request->validate([
            'attendances'              => 'required|array',
            'attendances.*.student_id' => 'required|integer',
            'attendances.*.present'    => 'required|boolean',
            'attendances.*.note_ar'    => 'nullable|string|max:2000',
        ]);

        $studentIds = $teacher->students()->pluck('users.id')->toArray();

        foreach ($request->attendances as $row) {
            if (!in_array($row['student_id'], $studentIds)) continue;

            $sub = StepSubmission::firstOrCreate(
                ['step_id' => $step->id, 'student_id' => $row['student_id']],
                ['status' => 'not_started']
            );

            if ($row['present']) {
                $sub->update([
                    'status'          => 'approved',
                    'grade_awarded'   => $step->grade_upper,
                    'approved_by'     => $teacher->id,
                    'approved_at'     => now(),
                    'teacher_note_ar' => $row['note_ar'] ?? null,
                ]);
            } else {
                // Mark absent — reset to not_started if previously approved by attendance
                if ($sub->status === 'approved' && $sub->approved_by === $teacher->id) {
                    $sub->update(['status' => 'not_started', 'grade_awarded' => null, 'approved_at' => null]);
                }
            }
        }

        return $this->successResponse(null);
    }
}
