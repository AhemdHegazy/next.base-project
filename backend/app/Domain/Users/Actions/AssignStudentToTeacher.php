<?php

namespace App\Domain\Users\Actions;

use App\Models\User;
use Illuminate\Support\Facades\DB;

class AssignStudentToTeacher
{
    /**
     * @param User|null $assignedBy Null means the student enrolled themselves via an
     *                              invite link; the pivot column is nullable for exactly this.
     */
    public function execute(User $teacher, User $student, ?User $assignedBy = null): void
    {
        abort_if($teacher->role !== 'teacher', 422, 'Target must be a teacher.');
        abort_if($student->role !== 'student', 422, 'Target must be a student.');
        abort_if(
            $teacher->area_id !== $student->area_id,
            422,
            'Teacher and student must be in the same area.'
        );
        abort_if($teacher->isAtCapacity(), 422, 'Teacher has reached the '.User::MAX_STUDENTS.'-student limit.');

        DB::transaction(function () use ($teacher, $student, $assignedBy) {
            // Remove existing assignment if student already has one
            DB::table('teacher_student')->where('student_id', $student->id)->delete();

            DB::table('teacher_student')->insert([
                'teacher_id'  => $teacher->id,
                'student_id'  => $student->id,
                'assigned_by' => $assignedBy?->id,
                'assigned_at' => now(),
                'created_at'  => now(),
                'updated_at'  => now(),
            ]);
        });
    }
}
