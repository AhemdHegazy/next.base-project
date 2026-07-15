<?php

use App\Models\CareerPath;
use App\Models\Category;
use App\Models\User;
use Database\Seeders\AssessmentCategoriesSeeder;
use Database\Seeders\AssessmentSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->seed(AssessmentSeeder::class);
    $this->seed(AssessmentCategoriesSeeder::class);

    $this->category = Category::where('name_ar', 'المهارات الذهنية')->first();
    $this->otherCategory = Category::where('name_ar', 'المهارات الرقمية')->first();

    $this->admin = User::factory()->admin()->create();
    $this->actingAs($this->admin, 'sanctum');
});

// ─── Store ────────────────────────────────────────────────────────────────────

test('admin can create a career path', function () {
    $response = $this->postJson('/api/v1/admin/career-paths', [
        'category_id' => $this->category->id,
        'name'        => 'عالم بيانات',
        'icon'        => 'brain',
        'type'        => 'path',
    ]);

    $response->assertCreated()
        ->assertJsonPath('data.name', 'عالم بيانات')
        ->assertJsonPath('data.type', 'path')
        ->assertJsonPath('data.category.name_ar', 'المهارات الذهنية');

    $this->assertDatabaseHas('career_paths', ['name' => 'عالم بيانات', 'type' => 'path']);
});

test('admin can create a role', function () {
    $this->postJson('/api/v1/admin/career-paths', [
        'category_id' => $this->category->id,
        'name'        => 'صانع قرار',
        'type'        => 'role',
    ])->assertCreated();

    $this->assertDatabaseHas('career_paths', ['name' => 'صانع قرار', 'type' => 'role']);
});

test('creating a career path with an invalid type fails validation', function () {
    $this->postJson('/api/v1/admin/career-paths', [
        'category_id' => $this->category->id,
        'name'        => 'اسم ما',
        'type'        => 'foo',
    ])->assertUnprocessable();
});

test('creating a career path without a name fails validation', function () {
    $this->postJson('/api/v1/admin/career-paths', [
        'category_id' => $this->category->id,
        'type'        => 'path',
    ])->assertUnprocessable();
});

test('creating a career path with a non-existent category fails validation', function () {
    $this->postJson('/api/v1/admin/career-paths', [
        'category_id' => 99999,
        'name'        => 'اسم ما',
        'type'        => 'path',
    ])->assertUnprocessable();
});

// ─── Index ────────────────────────────────────────────────────────────────────

// The list is paginated, so rows live at `data.data` and the count at `data.meta.total`.
// Asserting on `data` alone would count the envelope's two keys (data + meta) — which
// silently "passes" wherever the expected row count happens to be 2.

test('index filters career paths by category_id', function () {
    CareerPath::factory()->count(3)->create(['category_id' => $this->category->id, 'type' => 'path']);
    CareerPath::factory()->count(2)->create(['category_id' => $this->otherCategory->id, 'type' => 'path']);

    $this->getJson("/api/v1/admin/career-paths?category_id={$this->category->id}")
        ->assertOk()
        ->assertJsonCount(3, 'data.data')
        ->assertJsonPath('data.meta.total', 3);
});

test('index filters career paths by type', function () {
    CareerPath::factory()->count(3)->create(['category_id' => $this->category->id, 'type' => 'path']);
    CareerPath::factory()->count(2)->create(['category_id' => $this->category->id, 'type' => 'role']);

    $this->getJson('/api/v1/admin/career-paths?type=role')
        ->assertOk()
        ->assertJsonCount(2, 'data.data')
        ->assertJsonPath('data.meta.total', 2);
});

test('index filters career paths by category_id and type together', function () {
    CareerPath::factory()->count(4)->create(['category_id' => $this->category->id, 'type' => 'path']);
    CareerPath::factory()->count(2)->create(['category_id' => $this->category->id, 'type' => 'role']);
    CareerPath::factory()->count(5)->create(['category_id' => $this->otherCategory->id, 'type' => 'role']);

    $this->getJson("/api/v1/admin/career-paths?category_id={$this->category->id}&type=role")
        ->assertOk()
        ->assertJsonCount(2, 'data.data')
        ->assertJsonPath('data.meta.total', 2);
});

test('index filters career paths by search', function () {
    CareerPath::factory()->create(['category_id' => $this->category->id, 'type' => 'path', 'name' => 'عالم بيانات']);
    CareerPath::factory()->create(['category_id' => $this->category->id, 'type' => 'path', 'name' => 'مهندس عمليات']);

    $this->getJson('/api/v1/admin/career-paths?search=عالم')
        ->assertOk()
        ->assertJsonCount(1, 'data.data')
        ->assertJsonPath('data.data.0.name', 'عالم بيانات');
});

// ─── Pagination ───────────────────────────────────────────────────────────────

test('index paginates and honours per_page', function () {
    CareerPath::factory()->count(30)->create(['category_id' => $this->category->id, 'type' => 'path']);

    $this->getJson("/api/v1/admin/career-paths?category_id={$this->category->id}&per_page=10")
        ->assertOk()
        ->assertJsonCount(10, 'data.data')
        ->assertJsonPath('data.meta.total', 30)
        ->assertJsonPath('data.meta.per_page', 10)
        ->assertJsonPath('data.meta.current_page', 1)
        ->assertJsonPath('data.meta.last_page', 3);
});

test('index returns the requested page', function () {
    // `order` is what the list sorts by, so page 2 must start exactly where page 1 ended.
    collect(range(1, 25))->each(fn (int $i) => CareerPath::factory()->create([
        'category_id' => $this->category->id, 'type' => 'path', 'name' => "مسار {$i}", 'order' => $i,
    ]));

    $page1 = $this->getJson("/api/v1/admin/career-paths?category_id={$this->category->id}&per_page=10&page=1")
        ->assertOk()->json('data.data');
    $page2 = $this->getJson("/api/v1/admin/career-paths?category_id={$this->category->id}&per_page=10&page=2")
        ->assertOk()
        ->assertJsonPath('data.meta.current_page', 2)
        ->json('data.data');

    expect(collect($page1)->pluck('name')->all())->toBe(collect(range(1, 10))->map(fn ($i) => "مسار {$i}")->all())
        ->and(collect($page2)->pluck('name')->all())->toBe(collect(range(11, 20))->map(fn ($i) => "مسار {$i}")->all())
        // No row may appear on two pages.
        ->and(array_intersect(collect($page1)->pluck('id')->all(), collect($page2)->pluck('id')->all()))->toBe([]);
});

test('index clamps per_page to 100', function () {
    CareerPath::factory()->count(3)->create(['category_id' => $this->category->id, 'type' => 'path']);

    $this->getJson("/api/v1/admin/career-paths?category_id={$this->category->id}&per_page=100000")
        ->assertOk()
        ->assertJsonPath('data.meta.per_page', 100);
});

test('index rejects a per_page below 1 instead of dropping the LIMIT', function ($perPage) {
    CareerPath::factory()->count(3)->create(['category_id' => $this->category->id, 'type' => 'path']);

    // A negative per_page survives min(...,100); Eloquent then keeps it (truthy, so no
    // default) and the builder drops the negative limit, emitting `offset 0` with no
    // LIMIT — a 500 on MySQL, or the whole table on a driver that tolerates it.
    $this->getJson("/api/v1/admin/career-paths?category_id={$this->category->id}&per_page={$perPage}")
        ->assertOk()
        ->assertJsonPath('data.meta.per_page', 1)
        ->assertJsonCount(1, 'data.data');
})->with([
    'negative' => '-5',
    'zero'     => '0',
]);

// ─── Show / Update / Destroy ──────────────────────────────────────────────────

test('admin can view a career path', function () {
    $careerPath = CareerPath::factory()->create(['category_id' => $this->category->id]);

    $this->getJson("/api/v1/admin/career-paths/{$careerPath->id}")
        ->assertOk()
        ->assertJsonPath('data.id', $careerPath->id);
});

test('admin can update a career path', function () {
    $careerPath = CareerPath::factory()->create([
        'category_id' => $this->category->id,
        'name'        => 'الاسم القديم',
        'type'        => 'path',
    ]);

    $this->putJson("/api/v1/admin/career-paths/{$careerPath->id}", [
        'name' => 'الاسم الجديد',
        'type' => 'role',
    ])
        ->assertOk()
        ->assertJsonPath('data.name', 'الاسم الجديد')
        ->assertJsonPath('data.type', 'role');

    $this->assertDatabaseHas('career_paths', ['id' => $careerPath->id, 'name' => 'الاسم الجديد', 'type' => 'role']);
});

test('updating a career path with an invalid type fails validation', function () {
    $careerPath = CareerPath::factory()->create(['category_id' => $this->category->id]);

    $this->putJson("/api/v1/admin/career-paths/{$careerPath->id}", ['type' => 'foo'])
        ->assertUnprocessable();
});

test('admin can delete a career path', function () {
    $careerPath = CareerPath::factory()->create(['category_id' => $this->category->id]);

    $this->deleteJson("/api/v1/admin/career-paths/{$careerPath->id}")->assertOk();

    $this->assertDatabaseMissing('career_paths', ['id' => $careerPath->id]);
});

// ─── Categories helper ────────────────────────────────────────────────────────

test('admin can list the skill domain categories', function () {
    $this->getJson('/api/v1/admin/career-paths/categories')
        ->assertOk()
        ->assertJsonCount(4, 'data')
        ->assertJsonPath('data.0.name_ar', 'المهارات الذهنية');
});

// ─── Authorization ────────────────────────────────────────────────────────────

test('non-admin cannot list career paths', function () {
    $teacher = User::factory()->teacher()->create();
    $this->actingAs($teacher, 'sanctum');

    $this->getJson('/api/v1/admin/career-paths')->assertForbidden();
});

test('non-admin cannot create a career path', function () {
    $teacher = User::factory()->teacher()->create();
    $this->actingAs($teacher, 'sanctum');

    $this->postJson('/api/v1/admin/career-paths', [
        'category_id' => $this->category->id,
        'name'        => 'اسم ما',
        'type'        => 'path',
    ])->assertForbidden();
});

test('non-admin cannot list career path categories', function () {
    $teacher = User::factory()->teacher()->create();
    $this->actingAs($teacher, 'sanctum');

    $this->getJson('/api/v1/admin/career-paths/categories')->assertForbidden();
});
