<?php

use App\Models\Area;
use App\Models\Assessment;
use App\Models\Category;
use App\Models\Department;
use App\Models\District;
use App\Models\Journey;
use App\Models\Level;
use App\Models\School;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->actingAs(User::factory()->admin()->create(), 'sanctum');
});

// ─── The seven FormRequest-backed endpoints ──────────────────────────────────

test('an area saves with no english name', function () {
    $this->postJson('/api/v1/admin/areas', ['name_ar' => 'منطقة الرياض'])
        ->assertCreated();

    expect(Area::where('name_ar', 'منطقة الرياض')->first()->name_en)->toBeNull();
});

test('a department saves with no english name', function () {
    $area = Area::factory()->create();

    $this->postJson('/api/v1/admin/departments', [
        'name_ar' => 'إدارة شمال الرياض',
        'area_id' => $area->id,
    ])->assertCreated();

    expect(Department::where('name_ar', 'إدارة شمال الرياض')->first()->name_en)->toBeNull();
});

test('a district saves with no english name', function () {
    $area = Area::factory()->create();

    $this->postJson('/api/v1/admin/districts', [
        'name_ar' => 'حي النرجس',
        'area_id' => $area->id,
    ])->assertCreated();

    expect(District::where('name_ar', 'حي النرجس')->first()->name_en)->toBeNull();
});

test('a school saves with no english name', function () {
    $area       = Area::factory()->create();
    $department = Department::factory()->create(['area_id' => $area->id]);

    $this->postJson('/api/v1/admin/schools', [
        'name_ar'       => 'مدرسة المستقبل',
        'area_id'       => $area->id,
        'department_id' => $department->id,
    ])->assertCreated();

    expect(School::where('name_ar', 'مدرسة المستقبل')->first()->name_en)->toBeNull();
});

test('a category saves with no english name', function () {
    $this->postJson('/api/v1/admin/categories', ['name_ar' => 'التفكير الناقد'])
        ->assertCreated();

    expect(Category::where('name_ar', 'التفكير الناقد')->first()->name_en)->toBeNull();
});

test('a level saves with no english name', function () {
    // No CategoryFactory exists — go through the endpoint the test above proves.
    $categoryId = $this->postJson('/api/v1/admin/categories', ['name_ar' => 'مجال المهارات'])
        ->assertCreated()->json('data.id');

    $this->postJson('/api/v1/admin/levels', [
        'name_ar'     => 'مستوى متقدم',
        'min_score'   => 80,
        'max_score'   => 100,
        'order'       => 1,
        'type'        => 'category',
        'category_id' => $categoryId,
    ])->assertCreated();

    expect(Level::where('name_ar', 'مستوى متقدم')->first()->name_en)->toBeNull();
});

// ─── The journey stack, which validates inline rather than via FormRequests ───

test('a journey saves with no english title', function () {
    $this->postJson('/api/v1/admin/journeys', ['title_ar' => 'رحلة المهارات'])
        ->assertCreated();

    expect(Journey::where('title_ar', 'رحلة المهارات')->first()->title_en)->toBeNull();
});

test('a phase, a station and a step all save with no english title', function () {
    $journey = Journey::create(['title_ar' => 'رحلة', 'is_active' => false]);

    $phaseId = $this->postJson("/api/v1/admin/journeys/{$journey->id}/phases", [
        'title_ar' => 'المرحلة الأولى',
    ])->assertCreated()->json('data.id');

    $stationId = $this->postJson("/api/v1/admin/phases/{$phaseId}/stations", [
        'title_ar' => 'المحطة الأولى',
    ])->assertCreated()->json('data.id');

    $this->postJson("/api/v1/admin/stations/{$stationId}/steps", [
        'title_ar' => 'الخطوة الأولى',
        'type'     => 'step',
    ])->assertCreated();
});

// ─── The slug generators that Arabic-only titles used to break ───────────────

test('two arabic-only assessments do not collide on an empty slug', function () {
    $first  = $this->postJson('/api/v1/admin/assessments', ['title_ar' => 'القياس القبلي', 'pass_score' => 60])
        ->assertCreated()->json('data.id');
    $second = $this->postJson('/api/v1/admin/assessments', ['title_ar' => 'القياس البعدي', 'pass_score' => 60])
        ->assertCreated()->json('data.id');

    $slugs = Assessment::whereIn('id', [$first, $second])->pluck('slug');

    expect($slugs)->each->not->toBeEmpty();
    expect($slugs->unique())->toHaveCount(2);
});

test('two arabic-only areas do not collide on an empty slug', function () {
    $this->postJson('/api/v1/admin/areas', ['name_ar' => 'منطقة الرياض'])->assertCreated();
    $this->postJson('/api/v1/admin/areas', ['name_ar' => 'منطقة مكة'])->assertCreated();

    $slugs = Area::pluck('slug');

    expect($slugs)->each->not->toBeEmpty();
    expect($slugs->unique())->toHaveCount($slugs->count());
});
