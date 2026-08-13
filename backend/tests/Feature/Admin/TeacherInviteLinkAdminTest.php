<?php

use App\Models\Area;
use App\Models\Department;
use App\Models\School;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->admin = User::factory()->admin()->create();
    $this->area = Area::factory()->create();
    $this->dept = Department::factory()->create(['area_id' => $this->area->id]);
    $this->school = School::factory()->create([
        'area_id'       => $this->area->id,
        'department_id' => $this->dept->id,
    ]);
});

test('admin create teacher response includes invite_code', function () {
    $this->actingAs($this->admin, 'sanctum')
        ->postJson('/api/v1/admin/users', [
            'name'          => 'ميسر جديد',
            'email'         => 'new-teacher@example.com',
            'password'      => 'password123',
            'role'          => 'teacher',
            'address'       => 'عنوان تجريبي',
            'area_id'       => $this->area->id,
            'department_id' => $this->dept->id,
            'school_id'     => $this->school->id,
        ])
        ->assertCreated()
        ->assertJsonPath('data.role', 'teacher')
        ->assertJsonPath('data.invite_code', fn ($c) => is_string($c) && strlen($c) === 10);
});

test('admin can mint invite code for a legacy teacher without one', function () {
    $teacher = User::factory()->teacher()->create([
        'area_id'       => $this->area->id,
        'department_id' => $this->dept->id,
        'school_id'     => $this->school->id,
    ]);
    User::withoutEvents(fn () => $teacher->forceFill(['invite_code' => null])->save());
    expect($teacher->fresh()->invite_code)->toBeNull();

    $this->actingAs($this->admin, 'sanctum')
        ->postJson("/api/v1/admin/users/{$teacher->id}/ensure-invite-link")
        ->assertOk()
        ->assertJsonPath('data.minted', true)
        ->assertJsonPath('data.code', fn ($c) => is_string($c) && strlen($c) === 10);

    expect($teacher->fresh()->invite_code)->not->toBeNull();
});

test('admin ensure-invite-link rejects non-teachers', function () {
    $student = User::factory()->student()->create();

    $this->actingAs($this->admin, 'sanctum')
        ->postJson("/api/v1/admin/users/{$student->id}/ensure-invite-link")
        ->assertStatus(422);
});
