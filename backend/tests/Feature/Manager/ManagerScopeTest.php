<?php

use App\Models\Area;
use App\Models\Department;
use App\Models\School;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->area = Area::factory()->create();
    $this->otherArea = Area::factory()->create();
    $this->manager = User::factory()->manager()->create(['area_id' => $this->area->id]);
    $this->actingAs($this->manager, 'sanctum');
});

// ─── Departments ──────────────────────────────────────────────────────────────

test('manager can list own area departments', function () {
    Department::factory()->count(2)->create(['area_id' => $this->area->id]);
    Department::factory()->create(['area_id' => $this->otherArea->id]);

    $response = $this->getJson('/api/manager/departments');

    $response->assertOk();
    expect($response->json('data'))->toHaveCount(2);
});

test('manager can create department in own area', function () {
    $response = $this->postJson('/api/manager/departments', [
        'name_ar' => 'إدارة تعليمية',
        'name_en' => 'Education Department',
    ]);

    $response->assertCreated();
    expect($response->json('data.area_id'))->toBe($this->area->id);
});

test('manager cannot access another area department', function () {
    $dept = Department::factory()->create(['area_id' => $this->otherArea->id]);

    $this->getJson("/api/manager/departments/{$dept->id}")->assertForbidden();
});

test('manager cannot update another area department', function () {
    $dept = Department::factory()->create(['area_id' => $this->otherArea->id]);

    $this->putJson("/api/manager/departments/{$dept->id}", ['name_en' => 'Hack'])->assertForbidden();
});

test('manager cannot delete another area department', function () {
    $dept = Department::factory()->create(['area_id' => $this->otherArea->id]);

    $this->deleteJson("/api/manager/departments/{$dept->id}")->assertForbidden();
});

// ─── Schools ─────────────────────────────────────────────────────────────────

test('manager can list own area schools', function () {
    $dept = Department::factory()->create(['area_id' => $this->area->id]);
    School::factory()->count(3)->create(['area_id' => $this->area->id, 'department_id' => $dept->id]);
    School::factory()->create(['area_id' => $this->otherArea->id, 'department_id' => Department::factory()->create(['area_id' => $this->otherArea->id])->id]);

    $response = $this->getJson('/api/manager/schools');

    $response->assertOk();
    expect($response->json('data'))->toHaveCount(3);
});

test('manager cannot access another area school', function () {
    $otherDept = Department::factory()->create(['area_id' => $this->otherArea->id]);
    $school = School::factory()->create(['area_id' => $this->otherArea->id, 'department_id' => $otherDept->id]);

    $this->getJson("/api/manager/schools/{$school->id}")->assertForbidden();
});

// ─── Teachers / Students ─────────────────────────────────────────────────────

test('manager can list teachers in own area', function () {
    User::factory()->teacher()->count(3)->create(['area_id' => $this->area->id]);
    User::factory()->teacher()->count(2)->create(['area_id' => $this->otherArea->id]);

    $response = $this->getJson('/api/manager/teachers');

    $response->assertOk();
    expect($response->json('data'))->toHaveCount(3);
});

test('manager can list students in own area', function () {
    User::factory()->student()->count(4)->create(['area_id' => $this->area->id]);
    User::factory()->student()->create(['area_id' => $this->otherArea->id]);

    $response = $this->getJson('/api/manager/students');

    $response->assertOk();
    expect($response->json('data'))->toHaveCount(4);
});

test('non-manager cannot access manager routes', function () {
    $teacher = User::factory()->teacher()->create(['area_id' => $this->area->id]);
    $this->actingAs($teacher, 'sanctum');

    $this->getJson('/api/manager/departments')->assertForbidden();
});
