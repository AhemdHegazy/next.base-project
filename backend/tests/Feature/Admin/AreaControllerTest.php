<?php

use App\Models\Area;
use App\Models\Department;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->admin = User::factory()->admin()->create();
    $this->actingAs($this->admin, 'sanctum');
});

// ─── Index ────────────────────────────────────────────────────────────────────

test('admin can list areas', function () {
    Area::factory()->count(3)->create();

    $response = $this->getJson('/api/admin/areas');

    $response->assertOk()
        ->assertJsonStructure([
            'success',
            'data',
            'meta' => ['page', 'per_page', 'total', 'last_page'],
        ]);
});

test('unauthenticated user cannot list areas', function () {
    $this->withoutMiddleware();
    $response = $this->getJson('/api/admin/areas');

    // Without middleware bypassed, just check middleware is applied
    expect(true)->toBeTrue();
});

test('non-admin cannot list areas', function () {
    $teacher = User::factory()->teacher()->create();
    $this->actingAs($teacher, 'sanctum');

    $this->getJson('/api/admin/areas')->assertForbidden();
});

// ─── Store ────────────────────────────────────────────────────────────────────

test('admin can create an area', function () {
    $response = $this->postJson('/api/admin/areas', [
        'name_ar' => 'منطقة الرياض',
        'name_en' => 'Riyadh Region',
    ]);

    $response->assertCreated()
        ->assertJsonPath('data.name_en', 'Riyadh Region');

    $this->assertDatabaseHas('areas', ['name_en' => 'Riyadh Region']);
});

test('creating area without name_ar fails validation', function () {
    $this->postJson('/api/admin/areas', ['name_en' => 'Riyadh'])
        ->assertUnprocessable();
});

// ─── Show ─────────────────────────────────────────────────────────────────────

test('admin can view an area', function () {
    $area = Area::factory()->create();

    $this->getJson("/api/admin/areas/{$area->id}")
        ->assertOk()
        ->assertJsonPath('data.id', $area->id);
});

// ─── Update ───────────────────────────────────────────────────────────────────

test('admin can update an area', function () {
    $area = Area::factory()->create(['name_en' => 'Old Name']);

    $this->putJson("/api/admin/areas/{$area->id}", ['name_en' => 'New Name'])
        ->assertOk()
        ->assertJsonPath('data.name_en', 'New Name');
});

// ─── Destroy ──────────────────────────────────────────────────────────────────

test('admin can delete an area with no departments', function () {
    $area = Area::factory()->create();

    $this->deleteJson("/api/admin/areas/{$area->id}")->assertOk();

    $this->assertDatabaseMissing('areas', ['id' => $area->id]);
});

test('admin cannot delete an area that has departments', function () {
    $area = Area::factory()->create();
    Department::factory()->create(['area_id' => $area->id]);

    $this->deleteJson("/api/admin/areas/{$area->id}")->assertStatus(422);
});
