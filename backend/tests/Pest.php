<?php

/*
|--------------------------------------------------------------------------
| Test Case
|--------------------------------------------------------------------------
|
| The closure you provide to your test functions is always bound to a specific PHPUnit test
| case class. By default, that class is "PHPUnit\Framework\TestCase". Of course, you may
| need to change it using the "pest()" function to bind a different classes or traits.
|
*/

pest()->extend(Tests\TestCase::class)
 // ->use(Illuminate\Foundation\Testing\RefreshDatabase::class)
    ->in('Feature');

/*
|--------------------------------------------------------------------------
| Expectations
|--------------------------------------------------------------------------
|
| When you're writing tests, you often need to check that values meet certain conditions. The
| "expect()" function gives you access to a set of "expectations" methods that you can use
| to assert different things. Of course, you may extend the Expectation API at any time.
|
*/

expect()->extend('toBeOne', function () {
    return $this->toBe(1);
});

/*
|--------------------------------------------------------------------------
| Functions
|--------------------------------------------------------------------------
|
| While Pest is very powerful out-of-the-box, you may have some testing code specific to your
| project that you don't want to repeat in every file. Here you can also expose helpers as
| global functions to help you to reduce the number of lines of code in your test files.
|
*/

/**
 * Attach $count students to a teacher directly, bypassing AssignStudentToTeacher.
 *
 * Capacity tests need to reach the cap cheaply; going through the action would make
 * the cap enforce itself and the test could never set up the state it is testing.
 */
function attachStudents(\App\Models\User $teacher, int $count): void
{
    for ($i = 0; $i < $count; $i++) {
        $student = \App\Models\User::factory()->student()->create(['area_id' => $teacher->area_id]);

        \Illuminate\Support\Facades\DB::table('teacher_student')->insert([
            'teacher_id'  => $teacher->id,
            'student_id'  => $student->id,
            'assigned_by' => null,
            'assigned_at' => now(),
            'created_at'  => now(),
            'updated_at'  => now(),
        ]);
    }
}
