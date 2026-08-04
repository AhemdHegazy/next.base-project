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

test('an authenticated teacher reads their invite code and seat counts', function () {
    $response = $this->actingAs($this->teacher, 'sanctum')
        ->getJson('/api/v1/teacher/invite-link')
        ->assertOk();

    $data = $response->json('data');

    expect($data['code'])->toBeString()
        ->and(strlen($data['code']))->toBe(10)
        ->and($data['code'])->toBe($this->teacher->invite_code)
        ->and($data['students_count'])->toBeInt()
        ->and($data['seats_left'])->toBeInt()
        ->and($data['max_students'])->toBeInt();
});

test('max_students matches the model constant and seats_left is derived from it', function () {
    $response = $this->actingAs($this->teacher, 'sanctum')
        ->getJson('/api/v1/teacher/invite-link')
        ->assertOk();

    $data = $response->json('data');

    expect($data['max_students'])->toBe(User::MAX_STUDENTS)
        ->and($data['seats_left'])->toBe($data['max_students'] - $data['students_count']);
});

test('counts move as students are attached', function () {
    attachStudents($this->teacher, 3);

    $this->actingAs($this->teacher, 'sanctum')
        ->getJson('/api/v1/teacher/invite-link')
        ->assertOk()
        ->assertJsonPath('data.students_count', 3)
        ->assertJsonPath('data.seats_left', User::MAX_STUDENTS - 3);
});

test('a teacher with no invite code yet gets one minted on first read, and it persists', function () {
    // Bypass the saving hook so we start from a genuinely null code, as a legacy
    // bulk query-builder update would leave behind.
    User::withoutEvents(fn () => $this->teacher->forceFill(['invite_code' => null])->save());

    expect($this->teacher->fresh()->invite_code)->toBeNull();

    $response = $this->actingAs($this->teacher, 'sanctum')
        ->getJson('/api/v1/teacher/invite-link')
        ->assertOk();

    $code = $response->json('data.code');

    expect($code)->toBeString()
        ->and(strlen($code))->toBe(10)
        ->and($this->teacher->fresh()->invite_code)->toBe($code);
});

test('a student cannot read a teacher invite link', function () {
    $student = User::factory()->student()->create([
        'area_id'       => $this->area->id,
        'department_id' => $this->dept->id,
        'school_id'     => $this->school->id,
    ]);

    $this->actingAs($student, 'sanctum')
        ->getJson('/api/v1/teacher/invite-link')
        ->assertForbidden();
});

test('a manager cannot read a teacher invite link', function () {
    $manager = User::factory()->manager()->create([
        'area_id'       => $this->area->id,
        'department_id' => $this->dept->id,
    ]);

    $this->actingAs($manager, 'sanctum')
        ->getJson('/api/v1/teacher/invite-link')
        ->assertForbidden();
});

test('an unauthenticated request is rejected', function () {
    $this->getJson('/api/v1/teacher/invite-link')
        ->assertUnauthorized();
});

test('the returned code resolves through the public invite endpoint to the same teacher', function () {
    $response = $this->actingAs($this->teacher, 'sanctum')
        ->getJson('/api/v1/teacher/invite-link')
        ->assertOk();

    $code = $response->json('data.code');

    $this->getJson("/api/v1/public/invite/{$code}")
        ->assertOk()
        ->assertJsonPath('data.teacher.name', $this->teacher->name);
});
