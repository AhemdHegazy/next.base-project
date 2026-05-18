<?php

use App\Models\Activity;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->admin = User::factory()->admin()->create();
    $this->activity = Activity::factory()->create([
        'min_score' => 8,
        'max_score' => 10,
        'rubric_json' => [
            '8' => ['label_ar' => 'جيد', 'label_en' => 'Good', 'desc_ar' => '', 'desc_en' => ''],
            '9' => ['label_ar' => 'جيد جداً', 'label_en' => 'Above Average', 'desc_ar' => '', 'desc_en' => ''],
            '10' => ['label_ar' => 'ممتاز', 'label_en' => 'Excellent', 'desc_ar' => '', 'desc_en' => ''],
        ],
    ]);
    $this->actingAs($this->admin, 'sanctum');
});

test('admin can list activities', function () {
    Activity::factory()->count(2)->create();

    $response = $this->getJson('/api/admin/activities');

    $response->assertOk();
    expect(count($response->json('data')))->toBeGreaterThanOrEqual(3);
});

test('admin can update activity min and max score', function () {
    $response = $this->putJson("/api/admin/activities/{$this->activity->id}", [
        'min_score' => 7,
        'max_score' => 10,
    ]);

    $response->assertOk();
    expect($this->activity->fresh()->min_score)->toBe(7);
});

test('admin cannot set min_score greater than max_score', function () {
    $response = $this->putJson("/api/admin/activities/{$this->activity->id}", [
        'min_score' => 10,
        'max_score' => 8,
    ]);

    $response->assertUnprocessable();
});

test('admin can update rubric_json', function () {
    $newRubric = [
        '8' => ['label_ar' => 'مقبول', 'label_en' => 'Acceptable', 'desc_ar' => 'وصف', 'desc_en' => 'Desc'],
        '9' => ['label_ar' => 'جيد', 'label_en' => 'Good', 'desc_ar' => 'وصف', 'desc_en' => 'Desc'],
        '10' => ['label_ar' => 'ممتاز', 'label_en' => 'Excellent', 'desc_ar' => 'وصف', 'desc_en' => 'Desc'],
    ];

    $response = $this->putJson("/api/admin/activities/{$this->activity->id}", [
        'rubric_json' => $newRubric,
    ]);

    $response->assertOk();
    expect($this->activity->fresh()->rubric_json)->toMatchArray($newRubric);
});

test('non-admin cannot update activity config', function () {
    $teacher = User::factory()->teacher()->create();
    $this->actingAs($teacher, 'sanctum');

    $this->putJson("/api/admin/activities/{$this->activity->id}", ['min_score' => 7])
        ->assertForbidden();
});

test('public stats endpoint returns counts', function () {
    $this->getJson('/api/public/stats')->assertOk()
        ->assertJsonStructure([
            'data' => ['stats' => ['students', 'teachers', 'schools', 'areas']],
        ]);
});
