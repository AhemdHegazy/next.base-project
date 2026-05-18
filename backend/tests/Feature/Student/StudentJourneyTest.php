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

    Activity::factory()->count(3)->create(['station' => 1]);
    Activity::factory()->count(3)->create(['station' => 2]);

    $this->actingAs($this->student, 'sanctum');
});

// ─── Journey ──────────────────────────────────────────────────────────────────

test('student can view own journey grouped by station', function () {
    $response = $this->getJson('/api/student/journey');

    $response->assertOk()
        ->assertJsonStructure([
            'success',
            'data' => [
                'stations',
                'progress' => ['completed', 'total'],
            ],
        ]);

    expect($response->json('data.progress.total'))->toBe(6);
    expect($response->json('data.progress.completed'))->toBe(0);
});

test('student journey shows graded activities', function () {
    $activity = Activity::first();
    StudentGrade::create([
        'student_id' => $this->student->id,
        'teacher_id' => $this->teacher->id,
        'activity_id' => $activity->id,
        'score' => 9,
    ]);

    $response = $this->getJson('/api/student/journey');

    $response->assertOk();
    expect($response->json('data.progress.completed'))->toBe(1);
});

// ─── Grades ───────────────────────────────────────────────────────────────────

test('student can view own grades', function () {
    $activity = Activity::first();
    StudentGrade::create([
        'student_id' => $this->student->id,
        'teacher_id' => $this->teacher->id,
        'activity_id' => $activity->id,
        'score' => 10,
    ]);

    $response = $this->getJson('/api/student/grades');

    $response->assertOk();
    expect($response->json('data'))->toHaveCount(1);
    expect($response->json('data.0.score'))->toBe(10);
});

test('student cannot see other students grades via api', function () {
    $activity = Activity::first();
    StudentGrade::create([
        'student_id' => $this->otherStudent->id,
        'teacher_id' => $this->teacher->id,
        'activity_id' => $activity->id,
        'score' => 8,
    ]);

    $response = $this->getJson('/api/student/grades');

    $response->assertOk();
    expect($response->json('data'))->toHaveCount(0);
});

// ─── Teacher info ─────────────────────────────────────────────────────────────

test('student can see own assigned teacher', function () {
    $response = $this->getJson('/api/student/teacher');

    $response->assertOk();
    expect($response->json('data.id'))->toBe($this->teacher->id);
});

test('student with no teacher gets null teacher', function () {
    $this->actingAs($this->otherStudent, 'sanctum');

    $response = $this->getJson('/api/student/teacher');

    $response->assertOk();
    expect($response->json('data'))->toBeNull();
});

// ─── Progress ─────────────────────────────────────────────────────────────────

test('student progress returns completion percent', function () {
    $response = $this->getJson('/api/student/progress');

    $response->assertOk()
        ->assertJsonStructure([
            'data' => ['total_activities', 'graded', 'passed', 'completion_percent'],
        ]);

    expect($response->json('data.completion_percent'))->toEqual(0);
});

// ─── Access control ───────────────────────────────────────────────────────────

test('teacher cannot access student routes', function () {
    $this->actingAs($this->teacher, 'sanctum');

    $this->getJson('/api/student/journey')->assertForbidden();
});
