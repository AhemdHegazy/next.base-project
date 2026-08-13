<?php

use App\Models\Area;
use App\Models\Department;
use App\Models\School;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;

uses(RefreshDatabase::class);

beforeEach(function () {
    Mail::fake();

    $this->area = Area::factory()->create();
    $this->department = Department::factory()->create(['area_id' => $this->area->id]);
    $this->school = School::factory()->create([
        'area_id'       => $this->area->id,
        'department_id' => $this->department->id,
    ]);

    $this->otherArea = Area::factory()->create();
    $this->otherDepartment = Department::factory()->create(['area_id' => $this->otherArea->id]);
    $this->otherSchool = School::factory()->create([
        'area_id'       => $this->otherArea->id,
        'department_id' => $this->otherDepartment->id,
    ]);

    $this->manager = User::factory()->manager()->create([
        'area_id'       => $this->area->id,
        'department_id' => $this->department->id,
    ]);
});

function teacherPayload(School $school): array
{
    return [
        'name'     => 'ميسر جديد',
        'email'    => fake()->unique()->safeEmail(),
        'password' => 'password123',
        'address'  => 'عنوان تجريبي',
        'school_id'=> $school->id,
    ];
}

test('manager can create a teacher in their department school', function () {
    $payload = teacherPayload($this->school);

    $this->actingAs($this->manager, 'sanctum')
        ->postJson('/api/v1/manager/teachers', $payload)
        ->assertCreated()
        ->assertJsonPath('data.role', 'teacher')
        ->assertJsonPath('data.school_id', $this->school->id)
        ->assertJsonPath('data.department_id', $this->department->id)
        ->assertJsonPath('data.is_active', true);

    $this->assertDatabaseHas('users', [
        'email'         => $payload['email'],
        'role'          => 'teacher',
        'department_id' => $this->department->id,
        'school_id'     => $this->school->id,
        'is_active'     => true,
    ]);
});

test('manager cannot create a teacher in another department school', function () {
    $this->actingAs($this->manager, 'sanctum')
        ->postJson('/api/v1/manager/teachers', teacherPayload($this->otherSchool))
        ->assertStatus(422)
        ->assertJsonValidationErrors(['school_id']);
});

test('manager without department cannot create teachers', function () {
    $orphan = User::factory()->manager()->create([
        'area_id'       => $this->area->id,
        'department_id' => null,
    ]);

    $this->actingAs($orphan, 'sanctum')
        ->postJson('/api/v1/manager/teachers', teacherPayload($this->school))
        ->assertForbidden();
});

test('non-manager cannot create teachers via manager endpoint', function () {
    $teacher = User::factory()->teacher()->create([
        'area_id'       => $this->area->id,
        'department_id' => $this->department->id,
        'school_id'     => $this->school->id,
    ]);

    $this->actingAs($teacher, 'sanctum')
        ->postJson('/api/v1/manager/teachers', teacherPayload($this->school))
        ->assertForbidden();
});

test('client cannot force a different role or department', function () {
    $payload = teacherPayload($this->school) + [
        'role'          => 'admin',
        'department_id' => $this->otherDepartment->id,
        'area_id'       => $this->otherArea->id,
    ];

    $this->actingAs($this->manager, 'sanctum')
        ->postJson('/api/v1/manager/teachers', $payload)
        ->assertCreated()
        ->assertJsonPath('data.role', 'teacher')
        ->assertJsonPath('data.department_id', $this->department->id)
        ->assertJsonPath('data.area_id', $this->area->id);
});
