<?php

use App\Models\Area;
use App\Models\Department;
use App\Models\School;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->area = Area::factory()->create();
    $this->dept = Department::factory()->create(['area_id' => $this->area->id]);
    $this->school = School::factory()->create([
        'area_id'       => $this->area->id,
        'department_id' => $this->dept->id,
    ]);
    $this->manager = User::factory()->manager()->create([
        'area_id'       => $this->area->id,
        'department_id' => $this->dept->id,
    ]);
});

test('manager create teacher response includes invite_code', function () {
    $this->actingAs($this->manager, 'sanctum')
        ->postJson('/api/v1/manager/teachers', [
            'name'     => 'ميسر المنسق',
            'email'    => 'mgr-teacher@example.com',
            'password' => 'password123',
            'address'  => 'عنوان تجريبي',
            'school_id'=> $this->school->id,
        ])
        ->assertCreated()
        ->assertJsonPath('data.role', 'teacher')
        ->assertJsonPath('data.invite_code', fn ($c) => is_string($c) && strlen($c) === 10);
});

test('manager can ensure invite link for a teacher in their department', function () {
    $teacher = User::factory()->teacher()->create([
        'area_id'       => $this->area->id,
        'department_id' => $this->dept->id,
        'school_id'     => $this->school->id,
    ]);
    User::withoutEvents(fn () => $teacher->forceFill(['invite_code' => null])->save());

    $this->actingAs($this->manager, 'sanctum')
        ->postJson("/api/v1/manager/teachers/{$teacher->id}/ensure-invite-link")
        ->assertOk()
        ->assertJsonPath('data.minted', true)
        ->assertJsonPath('data.code', fn ($c) => is_string($c) && strlen($c) === 10);
});

test('manager cannot ensure invite link for a teacher outside their department', function () {
    $otherDept = Department::factory()->create(['area_id' => $this->area->id]);
    $otherSchool = School::factory()->create([
        'area_id'       => $this->area->id,
        'department_id' => $otherDept->id,
    ]);
    $teacher = User::factory()->teacher()->create([
        'area_id'       => $this->area->id,
        'department_id' => $otherDept->id,
        'school_id'     => $otherSchool->id,
    ]);

    $this->actingAs($this->manager, 'sanctum')
        ->postJson("/api/v1/manager/teachers/{$teacher->id}/ensure-invite-link")
        ->assertForbidden();
});
