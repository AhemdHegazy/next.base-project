<?php

use App\Models\Area;
use App\Models\Department;
use App\Models\School;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->admin = User::factory()->admin()->create();
    $this->actingAs($this->admin, 'sanctum');

    $this->area    = Area::factory()->create();
    $this->area2   = Area::factory()->create();
    $this->dept    = Department::factory()->create(['area_id' => $this->area->id]);
    $this->school  = School::factory()->create([
        'area_id' => $this->area->id,
        'department_id' => $this->dept->id,
    ]);

    $this->teacher = User::factory()->teacher()->create(['area_id' => $this->area->id]);
    $this->student = User::factory()->student()->create(['area_id' => $this->area->id]);
});

// ─── Index ────────────────────────────────────────────────────────────────────

test('admin can list teacher assignments', function () {
    $this->getJson('/api/admin/assignments')
        ->assertOk()
        ->assertJsonStructure(['success', 'data', 'meta']);
});

// ─── Assign ───────────────────────────────────────────────────────────────────

test('admin can assign a student to a teacher in same area', function () {
    $this->postJson('/api/admin/assignments', [
        'teacher_id' => $this->teacher->id,
        'student_id' => $this->student->id,
    ])->assertCreated();

    $this->assertDatabaseHas('teacher_student', [
        'teacher_id' => $this->teacher->id,
        'student_id' => $this->student->id,
    ]);
});

test('cannot assign student to teacher in different area', function () {
    $otherStudent = User::factory()->student()->create(['area_id' => $this->area2->id]);

    $this->postJson('/api/admin/assignments', [
        'teacher_id' => $this->teacher->id,
        'student_id' => $otherStudent->id,
    ])->assertStatus(422);
});

test('cannot assign non-teacher as teacher', function () {
    $notTeacher = User::factory()->manager()->create(['area_id' => $this->area->id]);

    $this->postJson('/api/admin/assignments', [
        'teacher_id' => $notTeacher->id,
        'student_id' => $this->student->id,
    ])->assertStatus(422);
});

test('cannot assign non-student as student', function () {
    $notStudent = User::factory()->teacher()->create(['area_id' => $this->area->id]);

    $this->postJson('/api/admin/assignments', [
        'teacher_id' => $this->teacher->id,
        'student_id' => $notStudent->id,
    ])->assertStatus(422);
});

test('reassigning student removes old assignment', function () {
    $teacher2 = User::factory()->teacher()->create(['area_id' => $this->area->id]);

    // First assignment
    $this->postJson('/api/admin/assignments', [
        'teacher_id' => $this->teacher->id,
        'student_id' => $this->student->id,
    ])->assertCreated();

    // Reassign to teacher2
    $this->postJson('/api/admin/assignments', [
        'teacher_id' => $teacher2->id,
        'student_id' => $this->student->id,
    ])->assertCreated();

    $this->assertDatabaseMissing('teacher_student', [
        'teacher_id' => $this->teacher->id,
        'student_id' => $this->student->id,
    ]);
    $this->assertDatabaseHas('teacher_student', [
        'teacher_id' => $teacher2->id,
        'student_id' => $this->student->id,
    ]);
});

test('teacher at capacity cannot accept more students', function () {
    // Mock 100 students by creating teacher_student rows directly
    $students = User::factory()->student()->count(100)->create(['area_id' => $this->area->id]);
    foreach ($students as $s) {
        \Illuminate\Support\Facades\DB::table('teacher_student')->insert([
            'teacher_id' => $this->teacher->id,
            'student_id' => $s->id,
            'assigned_at' => now(),
        ]);
    }

    $extraStudent = User::factory()->student()->create(['area_id' => $this->area->id]);

    $this->postJson('/api/admin/assignments', [
        'teacher_id' => $this->teacher->id,
        'student_id' => $extraStudent->id,
    ])->assertStatus(422);
});

// ─── Unassign ─────────────────────────────────────────────────────────────────

test('admin can unassign a student', function () {
    \Illuminate\Support\Facades\DB::table('teacher_student')->insert([
        'teacher_id' => $this->teacher->id,
        'student_id' => $this->student->id,
        'assigned_at' => now(),
    ]);

    $this->deleteJson("/api/admin/assignments/{$this->student->id}")->assertOk();

    $this->assertDatabaseMissing('teacher_student', [
        'student_id' => $this->student->id,
    ]);
});

test('non-admin cannot manage assignments', function () {
    $teacher = User::factory()->teacher()->create(['area_id' => $this->area->id]);
    $this->actingAs($teacher, 'sanctum');

    $this->postJson('/api/admin/assignments', [
        'teacher_id' => $this->teacher->id,
        'student_id' => $this->student->id,
    ])->assertForbidden();
});
