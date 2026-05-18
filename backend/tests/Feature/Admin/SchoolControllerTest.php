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
    $this->area = Area::factory()->create();
    $this->department = Department::factory()->create(['area_id' => $this->area->id]);
});

test('admin can list schools', function () {
    School::factory()->count(2)->create([
        'area_id' => $this->area->id,
        'department_id' => $this->department->id,
    ]);

    $this->getJson('/api/admin/schools')
        ->assertOk()
        ->assertJsonStructure(['success', 'data', 'meta']);
});

test('non-admin cannot list schools', function () {
    $this->actingAs(User::factory()->student()->create(['area_id' => $this->area->id]), 'sanctum');
    $this->getJson('/api/admin/schools')->assertForbidden();
});

test('admin can create a school', function () {
    $this->postJson('/api/admin/schools', [
        'area_id'       => $this->area->id,
        'department_id' => $this->department->id,
        'name_ar'       => 'مدرسة الأمل',
        'name_en'       => 'Al Amal School',
    ])->assertCreated()->assertJsonPath('data.name_en', 'Al Amal School');
});

test('creating school without area_id fails', function () {
    $this->postJson('/api/admin/schools', [
        'department_id' => $this->department->id,
        'name_ar' => 'Test', 'name_en' => 'Test',
    ])->assertUnprocessable();
});

test('admin can update a school', function () {
    $school = School::factory()->create([
        'area_id' => $this->area->id,
        'department_id' => $this->department->id,
    ]);

    $this->putJson("/api/admin/schools/{$school->id}", ['name_en' => 'Updated School'])
        ->assertOk()->assertJsonPath('data.name_en', 'Updated School');
});

test('admin can delete a school', function () {
    $school = School::factory()->create([
        'area_id' => $this->area->id,
        'department_id' => $this->department->id,
    ]);

    $this->deleteJson("/api/admin/schools/{$school->id}")->assertOk();
    $this->assertDatabaseMissing('schools', ['id' => $school->id]);
});
