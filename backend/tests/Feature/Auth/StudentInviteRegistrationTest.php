<?php

use App\Models\Area;
use App\Models\Department;
use App\Models\School;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->area   = Area::factory()->create();
    $this->dept   = Department::factory()->create(['area_id' => $this->area->id]);
    $this->school = School::factory()->create([
        'area_id'       => $this->area->id,
        'department_id' => $this->dept->id,
    ]);

    $this->teacher = User::factory()->teacher()->create([
        'area_id'       => $this->area->id,
        'department_id' => $this->dept->id,
        'school_id'     => $this->school->id,
    ]);
});

function payload(User $teacher, array $overrides = []): array
{
    return array_merge([
        'invite_code'           => $teacher->invite_code,
        'name'                  => 'طالب تجريبي',
        'email'                 => 'student@example.com',
        'password'              => 'Passw0rd!',
        'password_confirmation' => 'Passw0rd!',
    ], $overrides);
}

test('a valid code creates an active student attached to the teacher', function () {
    $this->postJson('/api/v1/auth/register-student', payload($this->teacher))
        ->assertCreated()
        ->assertJsonPath('data.user.role', 'student');

    $student = User::where('email', 'student@example.com')->first();

    expect($student->is_active)->toBeTrue();

    $this->assertDatabaseHas('teacher_student', [
        'teacher_id'  => $this->teacher->id,
        'student_id'  => $student->id,
        'assigned_by' => null,
    ]);
});

test('the student inherits the teacher geography', function () {
    $this->postJson('/api/v1/auth/register-student', payload($this->teacher))
        ->assertCreated();

    $student = User::where('email', 'student@example.com')->first();

    expect($student->area_id)->toBe($this->teacher->area_id)
        ->and($student->department_id)->toBe($this->teacher->department_id)
        ->and($student->school_id)->toBe($this->teacher->school_id);
});

test('no token is returned', function () {
    $this->postJson('/api/v1/auth/register-student', payload($this->teacher))
        ->assertCreated()
        ->assertJsonMissingPath('data.access_token');
});

test('an unknown code is rejected', function () {
    $this->postJson('/api/v1/auth/register-student', payload($this->teacher, [
        'invite_code' => 'ZZZZZZZZZZ',
    ]))->assertStatus(404)->assertJsonPath('error.code', 'INVITE_NOT_FOUND');

    expect(User::where('email', 'student@example.com')->exists())->toBeFalse();
});

test('a deactivated teacher is rejected', function () {
    $this->teacher->update(['is_active' => false]);

    $this->postJson('/api/v1/auth/register-student', payload($this->teacher))
        ->assertStatus(403)->assertJsonPath('error.code', 'INVITE_INACTIVE');

    expect(User::where('email', 'student@example.com')->exists())->toBeFalse();
});

test('the fiftieth student is accepted and the fifty-first is not', function () {
    attachStudents($this->teacher, User::MAX_STUDENTS - 1);

    $this->postJson('/api/v1/auth/register-student', payload($this->teacher))
        ->assertCreated();

    $this->postJson('/api/v1/auth/register-student', payload($this->teacher, [
        'email' => 'overflow@example.com',
    ]))->assertStatus(409)->assertJsonPath('error.code', 'INVITE_FULL');

    expect(User::where('email', 'overflow@example.com')->exists())->toBeFalse();
});

test('a duplicate email returns a field error and creates nothing', function () {
    User::factory()->student()->create(['email' => 'student@example.com']);

    $this->postJson('/api/v1/auth/register-student', payload($this->teacher))
        ->assertStatus(422)
        ->assertJsonValidationErrors(['email']);

    expect(User::where('email', 'student@example.com')->count())->toBe(1);
});

test('a mismatched password confirmation is rejected', function () {
    $this->postJson('/api/v1/auth/register-student', payload($this->teacher, [
        'password_confirmation' => 'Different1!',
    ]))->assertStatus(422)->assertJsonValidationErrors(['password']);
});

test('validation errors use the message-and-errors shape the SPA reads', function () {
    $this->postJson('/api/v1/auth/register-student', payload($this->teacher, ['email' => 'not-an-email']))
        ->assertStatus(422)
        ->assertJsonStructure(['message', 'errors' => ['email']]);
});
