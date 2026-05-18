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
});

test('admin can list departments', function () {
    Department::factory()->count(3)->create(['area_id' => $this->area->id]);

    $this->getJson('/api/admin/departments')
        ->assertOk()
        ->assertJsonStructure(['success', 'data', 'meta']);
});

test('non-admin cannot list departments', function () {
    $this->actingAs(User::factory()->teacher()->create(['area_id' => $this->area->id]), 'sanctum');
    $this->getJson('/api/admin/departments')->assertForbidden();
});

test('admin can create a department', function () {
    $this->postJson('/api/admin/departments', [
        'area_id' => $this->area->id,
        'name_ar' => 'إدارة التعليم',
        'name_en' => 'Education Department',
    ])->assertCreated()->assertJsonPath('data.name_en', 'Education Department');

    $this->assertDatabaseHas('departments', ['name_en' => 'Education Department']);
});

test('creating department without area_id fails', function () {
    $this->postJson('/api/admin/departments', ['name_ar' => 'Test', 'name_en' => 'Test'])
        ->assertUnprocessable();
});

test('admin can update a department', function () {
    $dept = Department::factory()->create(['area_id' => $this->area->id]);

    $this->putJson("/api/admin/departments/{$dept->id}", ['name_en' => 'Updated'])
        ->assertOk()->assertJsonPath('data.name_en', 'Updated');
});

test('admin can delete a department with no schools', function () {
    $dept = Department::factory()->create(['area_id' => $this->area->id]);

    $this->deleteJson("/api/admin/departments/{$dept->id}")->assertOk();
    $this->assertDatabaseMissing('departments', ['id' => $dept->id]);
});

test('admin cannot delete a department that has schools', function () {
    $dept = Department::factory()->create(['area_id' => $this->area->id]);
    School::factory()->create(['area_id' => $this->area->id, 'department_id' => $dept->id]);

    $this->deleteJson("/api/admin/departments/{$dept->id}")->assertStatus(422);
});
