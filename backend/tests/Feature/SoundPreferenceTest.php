<?php

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

test('a user who never chose reads as unmuted', function () {
    $user = User::factory()->student()->create(['sound_muted' => null]);

    $this->actingAs($user, 'sanctum')
        ->getJson('/api/v1/me/sound')
        ->assertOk()
        ->assertJsonPath('data.muted', false);
});

test('muting persists and the next read returns it', function () {
    $user = User::factory()->student()->create(['sound_muted' => null]);

    $this->actingAs($user, 'sanctum')
        ->putJson('/api/v1/me/sound', ['muted' => true])
        ->assertOk()
        ->assertJsonPath('data.muted', true);

    $this->assertDatabaseHas('users', ['id' => $user->id, 'sound_muted' => 1]);

    $this->actingAs($user, 'sanctum')
        ->getJson('/api/v1/me/sound')
        ->assertOk()
        ->assertJsonPath('data.muted', true);
});

test('un-muting writes back to false', function () {
    $user = User::factory()->student()->create(['sound_muted' => true]);

    $this->actingAs($user, 'sanctum')
        ->putJson('/api/v1/me/sound', ['muted' => false])
        ->assertOk()
        ->assertJsonPath('data.muted', false);

    $this->assertDatabaseHas('users', ['id' => $user->id, 'sound_muted' => 0]);
});

test('a non-boolean muted is rejected', function () {
    $user = User::factory()->student()->create();

    $this->actingAs($user, 'sanctum')
        ->putJson('/api/v1/me/sound', ['muted' => 'يس'])
        ->assertStatus(422)
        ->assertJsonValidationErrors('muted');
});

test('muted is required', function () {
    $user = User::factory()->student()->create();

    $this->actingAs($user, 'sanctum')
        ->putJson('/api/v1/me/sound', [])
        ->assertStatus(422)
        ->assertJsonValidationErrors('muted');
});

test('a guest cannot read the preference', function () {
    $this->getJson('/api/v1/me/sound')->assertStatus(401);
});

// The routes carry no role: middleware on purpose — the mute belongs to the
// account, not to a dashboard. Every role must be able to read and write it.
test('every role can read and write its own flag', function (string $role) {
    $user = User::factory()->{$role}()->create(['sound_muted' => null]);

    $this->actingAs($user, 'sanctum')
        ->getJson('/api/v1/me/sound')
        ->assertOk()
        ->assertJsonPath('data.muted', false);

    $this->actingAs($user, 'sanctum')
        ->putJson('/api/v1/me/sound', ['muted' => true])
        ->assertOk()
        ->assertJsonPath('data.muted', true);

    expect($user->fresh()->sound_muted)->toBeTrue();
})->with(['student', 'teacher', 'manager', 'admin']);
