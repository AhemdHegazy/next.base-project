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
    $this->school = School::factory()->create([
        'area_id' => $this->area->id,
        'department_id' => $this->department->id,
    ]);
});

// ─── Index ────────────────────────────────────────────────────────────────────

test('admin can list users', function () {
    User::factory()->teacher()->count(3)->create(['area_id' => $this->area->id]);

    $this->getJson('/api/admin/users')
        ->assertOk()
        ->assertJsonStructure(['success', 'data', 'meta']);
});

test('non-admin cannot list users', function () {
    $teacher = User::factory()->teacher()->create(['area_id' => $this->area->id]);
    $this->actingAs($teacher, 'sanctum');

    $this->getJson('/api/admin/users')->assertForbidden();
});

// ─── Store ────────────────────────────────────────────────────────────────────

test('admin can create a manager', function () {
    $this->postJson('/api/admin/users', [
        'name'     => 'Test Manager',
        'email'    => 'manager@test.com',
        'password' => 'password123',
        'role'     => 'manager',
        'area_id'  => $this->area->id,
    ])->assertCreated()
        ->assertJsonPath('data.role', 'manager');
});

test('admin can create a teacher', function () {
    $this->postJson('/api/admin/users', [
        'name'          => 'Test Teacher',
        'email'         => 'teacher@test.com',
        'password'      => 'password123',
        'role'          => 'teacher',
        'area_id'       => $this->area->id,
        'department_id' => $this->department->id,
        'school_id'     => $this->school->id,
        'address'       => '123 Main St',
    ])->assertCreated()->assertJsonPath('data.role', 'teacher');
});

test('admin can create a student', function () {
    $this->postJson('/api/admin/users', [
        'name'          => 'Test Student',
        'email'         => 'student@test.com',
        'password'      => 'password123',
        'role'          => 'student',
        'area_id'       => $this->area->id,
        'department_id' => $this->department->id,
        'school_id'     => $this->school->id,
        'address'       => '456 School Rd',
    ])->assertCreated()->assertJsonPath('data.role', 'student');
});

test('creating user without required fields fails', function () {
    $this->postJson('/api/admin/users', ['email' => 'bad@test.com'])
        ->assertUnprocessable();
});

// ─── Update ───────────────────────────────────────────────────────────────────

test('admin can update a user', function () {
    $user = User::factory()->teacher()->create(['area_id' => $this->area->id]);

    $this->putJson("/api/admin/users/{$user->id}", ['name' => 'New Name'])
        ->assertOk()->assertJsonPath('data.name', 'New Name');
});

// ─── Activate / Deactivate ───────────────────────────────────────────────────

test('admin can deactivate a user', function () {
    $user = User::factory()->teacher()->create(['area_id' => $this->area->id, 'is_active' => true]);

    $this->postJson("/api/admin/users/{$user->id}/deactivate")->assertOk();

    $this->assertDatabaseHas('users', ['id' => $user->id, 'is_active' => false]);
});

test('admin can activate a user', function () {
    $user = User::factory()->teacher()->inactive()->create(['area_id' => $this->area->id]);

    $this->postJson("/api/admin/users/{$user->id}/activate")->assertOk();

    $this->assertDatabaseHas('users', ['id' => $user->id, 'is_active' => true]);
});

// ─── Destroy ──────────────────────────────────────────────────────────────────

test('admin can delete a user', function () {
    $user = User::factory()->student()->create(['area_id' => $this->area->id]);

    $this->deleteJson("/api/admin/users/{$user->id}")->assertOk();
    $this->assertDatabaseMissing('users', ['id' => $user->id]);
});
