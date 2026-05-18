<?php

namespace App\Domain\Users\Actions;

use App\Models\User;
use Illuminate\Support\Facades\DB;

class UnassignStudent
{
    public function execute(User $student): void
    {
        abort_if($student->role !== 'student', 422, 'Target must be a student.');

        DB::table('teacher_student')->where('student_id', $student->id)->delete();
    }
}
