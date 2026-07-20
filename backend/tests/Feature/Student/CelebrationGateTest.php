<?php

use App\Models\Category;
use App\Models\PassportRecord;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

/**
 * A student with an issued passport record. `has_badge`/`celebration_level` are
 * caller-controlled so each test can pin the exact gate state it exercises.
 * Returns [$student, $record].
 */
function celebrationGateContext(bool $hasBadge = false, int $level = 0): array
{
    $category = Category::firstOrCreate(
        ['name_ar' => 'المهارات الرقمية'],
        ['name_en' => 'Digital Skills', 'order' => 91, 'weight' => 1],
    );

    $student = User::factory()->student()->create(['name' => 'سارة المطيري']);
    $record  = PassportRecord::create([
        'student_id'        => $student->id,
        'category_id'       => $category->id,
        'score_percentage'  => 88,
        'total_score'       => 88,
        'has_badge'         => $hasBadge,
        'celebration_level' => $level,
        'issued_at'         => now(),
        'fields_json'       => ['student_name' => 'سارة المطيري'],
    ]);

    return [$student, $record];
}

test('a fresh passport reports a pending passport celebration at level 0', function () {
    [$student] = celebrationGateContext();

    $this->actingAs($student, 'sanctum')
        ->getJson('/api/v1/student/journey/passport')
        ->assertOk()
        ->assertJsonPath('data.celebration_level', 0)
        ->assertJsonPath('data.pending_celebration', 'passport')
        ->assertJsonPath('data.has_passport', true);
});

test('acknowledging the passport advances the level once and is idempotent', function () {
    [$student, $record] = celebrationGateContext();

    $this->actingAs($student, 'sanctum')
        ->postJson('/api/v1/student/journey/passport/celebrate', ['level' => 1])
        ->assertOk()
        ->assertJsonPath('data.celebration_level', 1);

    // A repeat call keeps it at 1 — never regresses, never double-advances.
    $this->actingAs($student, 'sanctum')
        ->postJson('/api/v1/student/journey/passport/celebrate', ['level' => 1])
        ->assertOk()
        ->assertJsonPath('data.celebration_level', 1);

    expect($record->fresh()->celebration_level)->toBe(1);

    // Nothing left to celebrate once acknowledged.
    $this->actingAs($student, 'sanctum')
        ->getJson('/api/v1/student/journey/passport')
        ->assertOk()
        ->assertJsonPath('data.pending_celebration', null);
});

test('a badge holder at level 1 reports a pending badge celebration and advances to 2', function () {
    [$student, $record] = celebrationGateContext(hasBadge: true, level: 1);

    $this->actingAs($student, 'sanctum')
        ->getJson('/api/v1/student/journey/passport')
        ->assertOk()
        ->assertJsonPath('data.pending_celebration', 'badge');

    $this->actingAs($student, 'sanctum')
        ->postJson('/api/v1/student/journey/passport/celebrate', ['level' => 2])
        ->assertOk()
        ->assertJsonPath('data.celebration_level', 2);

    expect($record->fresh()->celebration_level)->toBe(2);

    $this->actingAs($student, 'sanctum')
        ->getJson('/api/v1/student/journey/passport')
        ->assertOk()
        ->assertJsonPath('data.pending_celebration', null);
});

test('celebrating level 2 without a badge caps at 1 — an unearned badge is never celebrated', function () {
    [$student, $record] = celebrationGateContext(hasBadge: false, level: 0);

    $this->actingAs($student, 'sanctum')
        ->postJson('/api/v1/student/journey/passport/celebrate', ['level' => 2])
        ->assertOk()
        ->assertJsonPath('data.celebration_level', 1);

    expect($record->fresh()->celebration_level)->toBe(1);
});

test('with no passport record the endpoint returns null and celebrate 404s', function () {
    $student = User::factory()->student()->create();

    $this->actingAs($student, 'sanctum')
        ->getJson('/api/v1/student/journey/passport')
        ->assertOk()
        ->assertJsonPath('data', null);

    $this->actingAs($student, 'sanctum')
        ->postJson('/api/v1/student/journey/passport/celebrate', ['level' => 1])
        ->assertNotFound();
});
