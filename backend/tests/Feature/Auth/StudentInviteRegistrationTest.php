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

function registerUrl(User $teacher): string
{
    return "/api/v1/public/invite/{$teacher->invite_code}/register";
}

function payload(array $overrides = []): array
{
    return array_merge([
        'name'                  => 'طالب تجريبي',
        'email'                 => 'student@example.com',
        'password'              => 'Passw0rd!',
        'password_confirmation' => 'Passw0rd!',
    ], $overrides);
}

test('a valid code creates an active student attached to the teacher and returns a token', function () {
    $this->postJson(registerUrl($this->teacher), payload())
        ->assertCreated()
        ->assertJsonPath('data.user.role', 'student')
        ->assertJsonStructure(['data' => ['access_token', 'token_type', 'expires_in']]);

    $student = User::where('email', 'student@example.com')->first();

    expect($student->is_active)->toBeTrue()
        ->and($student->role)->toBe('student')
        ->and($student->area_id)->toBe($this->teacher->area_id)
        ->and($student->department_id)->toBe($this->teacher->department_id)
        ->and($student->school_id)->toBe($this->teacher->school_id);

    $this->assertDatabaseHas('teacher_student', [
        'teacher_id'  => $this->teacher->id,
        'student_id'  => $student->id,
        'assigned_by' => null,
    ]);
});

test('phone is persisted when supplied and null when omitted', function () {
    $this->postJson(registerUrl($this->teacher), payload(['phone' => '01012345678']))
        ->assertCreated();

    expect(User::where('email', 'student@example.com')->first()->phone)->toBe('01012345678');

    $this->postJson(registerUrl($this->teacher), payload(['email' => 'nophone@example.com']))
        ->assertCreated();

    expect(User::where('email', 'nophone@example.com')->first()->phone)->toBeNull();
});

test('the returned access token authenticates subsequent requests', function () {
    $response = $this->postJson(registerUrl($this->teacher), payload())->assertCreated();

    $token = $response->json('data.access_token');

    $this->withHeader('Authorization', "Bearer {$token}")
        ->getJson('/api/v1/auth/me')
        ->assertOk()
        ->assertJsonPath('data.user.email', 'student@example.com');
});

test('an unknown code is rejected', function () {
    $this->postJson('/api/v1/public/invite/ZZZZZZZZZZ/register', payload())
        ->assertStatus(404)->assertJsonPath('error.code', 'INVITE_NOT_FOUND');

    expect(User::where('email', 'student@example.com')->exists())->toBeFalse();
});

test('a deactivated teacher is rejected', function () {
    $this->teacher->update(['is_active' => false]);

    $this->postJson(registerUrl($this->teacher), payload())
        ->assertStatus(403)->assertJsonPath('error.code', 'INVITE_INACTIVE');

    expect(User::where('email', 'student@example.com')->exists())->toBeFalse();
});

test('the fiftieth student is accepted and the fifty-first is not', function () {
    attachStudents($this->teacher, User::MAX_STUDENTS - 1);

    $this->postJson(registerUrl($this->teacher), payload())
        ->assertCreated();

    $this->postJson(registerUrl($this->teacher), payload(['email' => 'overflow@example.com']))
        ->assertStatus(409)->assertJsonPath('error.code', 'INVITE_FULL');

    expect(User::where('email', 'overflow@example.com')->exists())->toBeFalse();
});

test('a duplicate email returns a field error and creates nothing', function () {
    User::factory()->student()->create(['email' => 'student@example.com']);

    $this->postJson(registerUrl($this->teacher), payload())
        ->assertStatus(422)
        ->assertJsonValidationErrors(['email']);

    expect(User::where('email', 'student@example.com')->count())->toBe(1);
});

test('a mismatched password confirmation is rejected', function () {
    $this->postJson(registerUrl($this->teacher), payload(['password_confirmation' => 'Different1!']))
        ->assertStatus(422)->assertJsonValidationErrors(['password']);
});

test('validation errors use the message-and-errors shape the SPA reads', function () {
    $this->postJson(registerUrl($this->teacher), payload(['email' => 'not-an-email']))
        ->assertStatus(422)
        ->assertJsonStructure(['message', 'errors' => ['email']]);
});
