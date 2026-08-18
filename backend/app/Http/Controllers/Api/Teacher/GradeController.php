<?php

namespace App\Http\Controllers\Api\Teacher;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\Activity;
use App\Models\GradeHistory;
use App\Models\StudentGrade;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class GradeController extends Controller
{
    use ApiResponse;

    public function activities(): JsonResponse
    {
        return $this->successResponse(
            Activity::orderBy('station')->orderBy('order')->get()
        );
    }

    public function index(Request $request): JsonResponse
    {
        $query = StudentGrade::whereHas('student', fn ($q) =>
            $q->whereIn('id', auth()->user()->students()->select('users.id'))
        )->with(['student:id,name,email', 'activity']);

        if ($request->student_id) {
            $query->where('student_id', $request->student_id);
        }

        return $this->successResponse($query->get());
    }

    public function store(Request $request): JsonResponse
    {
        $teacher = auth()->user();

        $request->validate([
            'student_id' => 'required|exists:users,id',
            'activity_id' => 'required|exists:activities,id',
            'score' => 'required|integer|min:1|max:10',
            'notes' => 'nullable|string|max:1000',
        ]);

        $isAssigned = $teacher->students()->where('users.id', $request->student_id)->exists();
        abort_unless($isAssigned, 403);

        $activity = Activity::findOrFail($request->activity_id);

        if ($request->score < $activity->min_score || $request->score > $activity->max_score) {
            return $this->errorResponse(
                "يجب أن تكون الدرجة بين {$activity->min_score} و {$activity->max_score}",
                'SCORE_OUT_OF_RANGE', null, 422
            );
        }

        if (StudentGrade::where('student_id', $request->student_id)->where('activity_id', $request->activity_id)->exists()) {
            return $this->errorResponse('الدرجة مسجلة بالفعل، استخدم التحديث لتعديلها', 'GRADE_EXISTS', null, 422);
        }

        $grade = StudentGrade::create([
            'student_id' => $request->student_id,
            'teacher_id' => $teacher->id,
            'activity_id' => $request->activity_id,
            'score' => $request->score,
            'notes' => $request->notes,
        ]);

        GradeHistory::create([
            'grade_id' => $grade->id,
            'changed_by' => $teacher->id,
            'old_score' => null,
            'new_score' => $grade->score,
            'new_notes' => $grade->notes,
        ]);

        return $this->successResponse($grade->load(['student:id,name', 'activity']), null, 201);
    }

    public function update(Request $request, StudentGrade $grade): JsonResponse
    {
        $teacher = auth()->user();

        $isAssigned = $teacher->students()->where('users.id', $grade->student_id)->exists();
        abort_unless($isAssigned, 403);

        $request->validate([
            'score' => 'sometimes|integer|min:1|max:10',
            'notes' => 'nullable|string|max:1000',
        ]);

        if (isset($request->score)) {
            $activity = $grade->activity;
            if ($request->score < $activity->min_score || $request->score > $activity->max_score) {
                return $this->errorResponse(
                    "يجب أن تكون الدرجة بين {$activity->min_score} و {$activity->max_score}",
                    'SCORE_OUT_OF_RANGE', null, 422
                );
            }
        }

        GradeHistory::create([
            'grade_id' => $grade->id,
            'changed_by' => $teacher->id,
            'old_score' => $grade->score,
            'new_score' => $request->score ?? $grade->score,
            'old_notes' => $grade->notes,
            'new_notes' => $request->notes ?? $grade->notes,
        ]);

        $grade->update($request->only('score', 'notes'));

        return $this->successResponse($grade->load(['student:id,name', 'activity']));
    }

    public function studentGrades(User $student): JsonResponse
    {
        $teacher = auth()->user();
        abort_unless($teacher->students()->where('users.id', $student->id)->exists(), 403);

        return $this->successResponse(
            StudentGrade::where('student_id', $student->id)
                ->with('activity')
                ->get()
        );
    }

    public function teacherReport(): JsonResponse
    {
        $teacher = auth()->user();
        $grades = StudentGrade::where('teacher_id', $teacher->id)
            ->with(['student:id,name', 'activity:id,title_ar,title_en,station'])
            ->get();

        return $this->successResponse($grades);
    }
}
