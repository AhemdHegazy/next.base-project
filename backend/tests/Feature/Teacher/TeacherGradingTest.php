<?php

use App\Models\Activity;
use App\Models\Area;
use App\Models\StudentGrade;
use App\Models\TeacherStudent;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->area = Area::factory()->create();
    $this->teacher = User::factory()->teacher()->create(['area_id' => $this->area->id]);
    $this->student = User::factory()->student()->create(['area_id' => $this->area->id]);
    $this->otherStudent = User::factory()->student()->create(['area_id' => $this->area->id]);

    TeacherStudent::create(['teacher_id' => $this->teacher->id, 'student_id' => $this->student->id]);

    $this->activity = Activity::factory()->create(['min_score' => 8, 'max_score' => 10]);

    $this->actingAs($this->teacher, 'sanctum');
});

// ─── Student list ─────────────────────────────────────────────────────────────

test('teacher can list own assigned students', function () {
    $response = $this->getJson('/api/teacher/students');

    $response->assertOk();
    expect($response->json('data'))->toHaveCount(1);
    expect($response->json('data.0.id'))->toBe($this->student->id);
});

test('teacher cannot see unassigned students', function () {
    $response = $this->getJson("/api/teacher/students/{$this->otherStudent->id}");

    $response->assertForbidden();
});

// ─── Grade submit ─────────────────────────────────────────────────────────────

test('teacher can submit grade within valid range', function () {
    $response = $this->postJson('/api/teacher/grades', [
        'student_id' => $this->student->id,
        'activity_id' => $this->activity->id,
        'score' => 9,
    ]);

    $response->assertCreated();
    expect(StudentGrade::count())->toBe(1);
    expect($response->json('data.score'))->toBe(9);
});

test('teacher cannot submit grade below min_score', function () {
    $response = $this->postJson('/api/teacher/grades', [
        'student_id' => $this->student->id,
        'activity_id' => $this->activity->id,
        'score' => 5,
    ]);

    $response->assertUnprocessable();
    expect($response->json('error.code'))->toBe('SCORE_OUT_OF_RANGE');
});

test('teacher cannot submit grade above max_score', function () {
    $response = $this->postJson('/api/teacher/grades', [
        'student_id' => $this->student->id,
        'activity_id' => $this->activity->id,
        'score' => 11,
    ]);

    $response->assertUnprocessable();
});

test('teacher cannot grade unassigned student', function () {
    $response = $this->postJson('/api/teacher/grades', [
        'student_id' => $this->otherStudent->id,
        'activity_id' => $this->activity->id,
        'score' => 9,
    ]);

    $response->assertForbidden();
});

// ─── Grade update ─────────────────────────────────────────────────────────────

test('teacher can update a grade and history is recorded', function () {
    $grade = StudentGrade::create([
        'student_id' => $this->student->id,
        'teacher_id' => $this->teacher->id,
        'activity_id' => $this->activity->id,
        'score' => 8,
    ]);

    $response = $this->putJson("/api/teacher/grades/{$grade->id}", ['score' => 10]);

    $response->assertOk();
    expect($grade->fresh()->score)->toBe(10);
    expect(\App\Models\GradeHistory::where('grade_id', $grade->id)->count())->toBe(1);
});

test('teacher cannot update grade of unassigned student', function () {
    $grade = StudentGrade::create([
        'student_id' => $this->otherStudent->id,
        'teacher_id' => $this->teacher->id,
        'activity_id' => $this->activity->id,
        'score' => 8,
    ]);

    $this->putJson("/api/teacher/grades/{$grade->id}", ['score' => 10])->assertForbidden();
});

// ─── Activities ───────────────────────────────────────────────────────────────

test('teacher can list activities with rubric', function () {
    Activity::factory()->count(3)->create();

    $response = $this->getJson('/api/teacher/activities');

    $response->assertOk();
    expect(count($response->json('data')))->toBeGreaterThanOrEqual(4); // 3 + beforeEach activity
});

// ─── Non-teacher cannot access ────────────────────────────────────────────────

test('student cannot access teacher routes', function () {
    $this->actingAs($this->student, 'sanctum');

    $this->getJson('/api/teacher/students')->assertForbidden();
});
