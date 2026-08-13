<?php

use App\Models\Area;
use App\Models\Department;
use App\Models\School;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->area = Area::factory()->create();
    $this->department = Department::factory()->create(['area_id' => $this->area->id]);
    $this->school = School::factory()->create([
        'area_id'       => $this->area->id,
        'department_id' => $this->department->id,
    ]);

    $this->teacher = User::factory()->teacher()->create([
        'area_id'       => $this->area->id,
        'department_id' => $this->department->id,
        'school_id'     => $this->school->id,
    ]);
});

function studentPayload(): array
{
    return [
        'name'                  => 'طالب جديد',
        'email'                 => fake()->unique()->safeEmail(),
        'password'              => 'password123',
        'password_confirmation' => 'password123',
    ];
}

test('teacher can create a student with email and password', function () {
    $payload = studentPayload();

    $this->actingAs($this->teacher, 'sanctum')
        ->postJson('/api/v1/teacher/students', $payload)
        ->assertCreated()
        ->assertJsonPath('data.role', 'student')
        ->assertJsonPath('data.school_id', $this->school->id)
        ->assertJsonPath('data.department_id', $this->department->id)
        ->assertJsonPath('data.area_id', $this->area->id)
        ->assertJsonPath('data.is_active', true)
        ->assertJsonPath('data.email', $payload['email']);

    $student = User::where('email', $payload['email'])->first();

    expect($student)->not->toBeNull()
        ->and(Hash::check('password123', $student->password))->toBeTrue();

    expect(
        DB::table('teacher_student')
            ->where('teacher_id', $this->teacher->id)
            ->where('student_id', $student->id)
            ->exists()
    )->toBeTrue();
});

test('created student inherits school from teacher even if client sends another school', function () {
    $otherSchool = School::factory()->create([
        'area_id'       => $this->area->id,
        'department_id' => $this->department->id,
    ]);

    $payload = studentPayload() + [
        'school_id'     => $otherSchool->id,
        'role'          => 'admin',
        'area_id'       => 999,
        'department_id' => 999,
    ];

    $this->actingAs($this->teacher, 'sanctum')
        ->postJson('/api/v1/teacher/students', $payload)
        ->assertCreated()
        ->assertJsonPath('data.role', 'student')
        ->assertJsonPath('data.school_id', $this->school->id)
        ->assertJsonPath('data.area_id', $this->area->id);
});

test('teacher without school cannot create students', function () {
    $orphan = User::factory()->teacher()->create([
        'area_id'       => $this->area->id,
        'department_id' => $this->department->id,
        'school_id'     => null,
    ]);

    $this->actingAs($orphan, 'sanctum')
        ->postJson('/api/v1/teacher/students', studentPayload())
        ->assertForbidden();
});

test('teacher at capacity cannot create more students', function () {
    attachStudents($this->teacher, User::MAX_STUDENTS);

    $this->actingAs($this->teacher, 'sanctum')
        ->postJson('/api/v1/teacher/students', studentPayload())
        ->assertStatus(422)
        ->assertJsonPath('error.code', 'TEACHER_AT_CAPACITY');
});

test('non-teacher cannot create students via teacher endpoint', function () {
    $manager = User::factory()->manager()->create([
        'area_id'       => $this->area->id,
        'department_id' => $this->department->id,
    ]);

    $this->actingAs($manager, 'sanctum')
        ->postJson('/api/v1/teacher/students', studentPayload())
        ->assertForbidden();
});

test('password confirmation is required', function () {
    $payload = studentPayload();
    unset($payload['password_confirmation']);

    $this->actingAs($this->teacher, 'sanctum')
        ->postJson('/api/v1/teacher/students', $payload)
        ->assertStatus(422)
        ->assertJsonValidationErrors(['password']);
});
