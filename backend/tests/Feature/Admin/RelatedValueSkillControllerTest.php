<?php

use App\Models\Category;
use App\Models\RelatedValueSkill;
use App\Models\Skill;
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

    // There is no SkillFactory — the model auto-generates `slug` from `name_en`.
    // The skill sits in `category`, so pairing it with `otherCategory` is the
    // cross-domain case the store/update guard rejects.
    $this->skill = Skill::create([
        'name_ar'     => 'مهارة التفكير',
        'name_en'     => 'Thinking Skill',
        'category_id' => $this->category->id,
    ]);

    $this->admin = User::factory()->admin()->create();
    $this->actingAs($this->admin, 'sanctum');
});

// ─── Store ────────────────────────────────────────────────────────────────────

test('admin can create a related value without a skill', function () {
    $response = $this->postJson('/api/v1/admin/related-value-skills', [
        'category_id' => $this->category->id,
        'title'       => 'الأمانة',
        'icon'        => 'brain',
        'type'        => 'قيمة',
    ]);

    $response->assertCreated()
        ->assertJsonPath('data.title', 'الأمانة')
        ->assertJsonPath('data.type', 'قيمة')
        ->assertJsonPath('data.skill_id', null)
        ->assertJsonPath('data.category.name_ar', 'المهارات الذهنية');

    $this->assertDatabaseHas('related_value_skills', ['title' => 'الأمانة', 'skill_id' => null]);
});

test('admin can create a related value linked to a skill', function () {
    $this->postJson('/api/v1/admin/related-value-skills', [
        'category_id' => $this->category->id,
        'skill_id'    => $this->skill->id,
        'title'       => 'الإتقان',
        'type'        => 'مهارة',
    ])
        ->assertCreated()
        ->assertJsonPath('data.skill_id', $this->skill->id)
        ->assertJsonPath('data.skill.name_ar', 'مهارة التفكير');

    $this->assertDatabaseHas('related_value_skills', [
        'title'    => 'الإتقان',
        'skill_id' => $this->skill->id,
    ]);
});

test('creating a related value without a title fails validation', function () {
    $this->postJson('/api/v1/admin/related-value-skills', [
        'category_id' => $this->category->id,
        'type'        => 'قيمة',
    ])->assertUnprocessable();
});

test('creating a related value without a type fails validation', function () {
    $this->postJson('/api/v1/admin/related-value-skills', [
        'category_id' => $this->category->id,
        'title'       => 'الأمانة',
    ])->assertUnprocessable();
});

test('creating a related value with a non-existent category fails validation', function () {
    $this->postJson('/api/v1/admin/related-value-skills', [
        'category_id' => 99999,
        'title'       => 'الأمانة',
        'type'        => 'قيمة',
    ])->assertUnprocessable();
});

test('creating a related value with a non-existent skill fails validation', function () {
    $this->postJson('/api/v1/admin/related-value-skills', [
        'category_id' => $this->category->id,
        'skill_id'    => 99999,
        'title'       => 'الأمانة',
        'type'        => 'قيمة',
    ])->assertUnprocessable();
});

// ─── Index ────────────────────────────────────────────────────────────────────

// The list is paginated, so rows live at `data.data` and the count at `data.meta.total`.
// Asserting on `data` alone would count the envelope's two keys (data + meta) — which
// silently "passes" wherever the expected row count happens to be 2.

test('index filters related values by category_id', function () {
    RelatedValueSkill::factory()->count(3)->create(['category_id' => $this->category->id]);
    RelatedValueSkill::factory()->count(2)->create(['category_id' => $this->otherCategory->id]);

    $this->getJson("/api/v1/admin/related-value-skills?category_id={$this->category->id}")
        ->assertOk()
        ->assertJsonCount(3, 'data.data')
        ->assertJsonPath('data.meta.total', 3);
});

test('index filters related values by skill_id', function () {
    RelatedValueSkill::factory()->count(2)->create([
        'category_id' => $this->category->id,
        'skill_id'    => $this->skill->id,
    ]);
    RelatedValueSkill::factory()->count(3)->create(['category_id' => $this->category->id]);

    $this->getJson("/api/v1/admin/related-value-skills?skill_id={$this->skill->id}")
        ->assertOk()
        ->assertJsonCount(2, 'data.data')
        ->assertJsonPath('data.meta.total', 2);
});

test('index filters related values by search', function () {
    RelatedValueSkill::factory()->create(['category_id' => $this->category->id, 'title' => 'الأمانة']);
    RelatedValueSkill::factory()->create(['category_id' => $this->category->id, 'title' => 'الإتقان']);

    $this->getJson('/api/v1/admin/related-value-skills?search=الأمانة')
        ->assertOk()
        ->assertJsonCount(1, 'data.data')
        ->assertJsonPath('data.data.0.title', 'الأمانة');
});

// ─── Pagination ───────────────────────────────────────────────────────────────

test('index paginates and honours per_page', function () {
    RelatedValueSkill::factory()->count(30)->create(['category_id' => $this->category->id]);

    $this->getJson("/api/v1/admin/related-value-skills?category_id={$this->category->id}&per_page=10")
        ->assertOk()
        ->assertJsonCount(10, 'data.data')
        ->assertJsonPath('data.meta.total', 30)
        ->assertJsonPath('data.meta.per_page', 10)
        ->assertJsonPath('data.meta.last_page', 3);
});

test('index rejects a per_page below 1 instead of dropping the LIMIT', function ($perPage) {
    RelatedValueSkill::factory()->count(3)->create(['category_id' => $this->category->id]);

    // A negative per_page survives min(...,100); Eloquent then keeps it (truthy, so no
    // default) and the builder drops the negative limit, emitting `offset 0` with no
    // LIMIT — a 500 on MySQL, or the whole table on a driver that tolerates it.
    $this->getJson("/api/v1/admin/related-value-skills?category_id={$this->category->id}&per_page={$perPage}")
        ->assertOk()
        ->assertJsonPath('data.meta.per_page', 1)
        ->assertJsonCount(1, 'data.data');
})->with([
    'negative' => '-5',
    'zero'     => '0',
]);

test('index clamps per_page to 100', function () {
    RelatedValueSkill::factory()->count(3)->create(['category_id' => $this->category->id]);

    $this->getJson("/api/v1/admin/related-value-skills?category_id={$this->category->id}&per_page=100000")
        ->assertOk()
        ->assertJsonPath('data.meta.per_page', 100);
});

// ─── Show / Update / Destroy ──────────────────────────────────────────────────

test('admin can view a related value', function () {
    $item = RelatedValueSkill::factory()->create(['category_id' => $this->category->id]);

    $this->getJson("/api/v1/admin/related-value-skills/{$item->id}")
        ->assertOk()
        ->assertJsonPath('data.id', $item->id);
});

test('admin can update a related value', function () {
    $item = RelatedValueSkill::factory()->create([
        'category_id' => $this->category->id,
        'title'       => 'العنوان القديم',
    ]);

    $this->putJson("/api/v1/admin/related-value-skills/{$item->id}", [
        'title' => 'العنوان الجديد',
        'type'  => 'مهارة',
    ])
        ->assertOk()
        ->assertJsonPath('data.title', 'العنوان الجديد')
        ->assertJsonPath('data.type', 'مهارة');

    $this->assertDatabaseHas('related_value_skills', [
        'id'    => $item->id,
        'title' => 'العنوان الجديد',
    ]);
});

test('admin can link and then clear the optional skill', function () {
    $item = RelatedValueSkill::factory()->create([
        'category_id' => $this->category->id,
        'skill_id'    => $this->skill->id,
    ]);

    $this->putJson("/api/v1/admin/related-value-skills/{$item->id}", ['skill_id' => null])
        ->assertOk()
        ->assertJsonPath('data.skill_id', null);

    $this->assertDatabaseHas('related_value_skills', ['id' => $item->id, 'skill_id' => null]);
});

// ─── Domain integrity ─────────────────────────────────────────────────────────
//
// A value's skill has to live in the value's own domain. Otherwise the row is
// offered by neither domain in the student worksheet — it just sits in the
// table looking configured.

test('creating a related value with a skill from another domain fails validation', function () {
    $this->postJson('/api/v1/admin/related-value-skills', [
        'category_id' => $this->otherCategory->id,   // المهارات الرقمية
        'skill_id'    => $this->skill->id,           // lives in المهارات الذهنية
        'title'       => 'قيمة مصنّفة خطأ',
        'type'        => 'قيمة',
    ])->assertUnprocessable()->assertJsonValidationErrors('skill_id');

    $this->assertDatabaseMissing('related_value_skills', ['title' => 'قيمة مصنّفة خطأ']);
});

test('creating a related value with a skill from its own domain still works', function () {
    $this->postJson('/api/v1/admin/related-value-skills', [
        'category_id' => $this->category->id,
        'skill_id'    => $this->skill->id,
        'title'       => 'قيمة صحيحة',
        'type'        => 'قيمة',
    ])->assertCreated()->assertJsonPath('data.skill_id', $this->skill->id);
});

test('moving a related value to a domain its skill does not belong to fails validation', function () {
    $item = RelatedValueSkill::factory()->create([
        'category_id' => $this->category->id,
        'skill_id'    => $this->skill->id,
    ]);

    $this->putJson("/api/v1/admin/related-value-skills/{$item->id}", [
        'category_id' => $this->otherCategory->id,
    ])->assertUnprocessable()->assertJsonValidationErrors('skill_id');
});

test('attaching a skill from another domain to an existing value fails validation', function () {
    // The row keeps its own category_id, so the guard falls back to it when the
    // request sends only skill_id.
    $item = RelatedValueSkill::factory()->create([
        'category_id' => $this->otherCategory->id,
        'skill_id'    => null,
    ]);

    $this->putJson("/api/v1/admin/related-value-skills/{$item->id}", [
        'skill_id' => $this->skill->id,
    ])->assertUnprocessable()->assertJsonValidationErrors('skill_id');
});

test('a domain-wide value is unaffected by the domain guard', function () {
    $item = RelatedValueSkill::factory()->create([
        'category_id' => $this->category->id,
        'skill_id'    => null,
    ]);

    $this->putJson("/api/v1/admin/related-value-skills/{$item->id}", [
        'category_id' => $this->otherCategory->id,
    ])->assertOk()->assertJsonPath('data.category_id', $this->otherCategory->id);
});

test('deleting a skill unlinks it but keeps the related value row', function () {
    $item = RelatedValueSkill::factory()->create([
        'category_id' => $this->category->id,
        'skill_id'    => $this->skill->id,
    ]);

    $this->skill->delete();

    // nullOnDelete: the row survives, the link is cleared.
    $this->assertDatabaseHas('related_value_skills', ['id' => $item->id, 'skill_id' => null]);
});

test('admin can delete a related value', function () {
    $item = RelatedValueSkill::factory()->create(['category_id' => $this->category->id]);

    $this->deleteJson("/api/v1/admin/related-value-skills/{$item->id}")->assertOk();

    $this->assertDatabaseMissing('related_value_skills', ['id' => $item->id]);
});

// ─── Domain card counts ───────────────────────────────────────────────────────

test('the career path categories endpoint reports related_values_count per domain', function () {
    RelatedValueSkill::factory()->count(5)->create(['category_id' => $this->category->id]);
    RelatedValueSkill::factory()->count(2)->create(['category_id' => $this->otherCategory->id]);

    $data = collect($this->getJson('/api/v1/admin/career-paths/categories')->assertOk()->json('data'));

    expect($data->firstWhere('id', $this->category->id)['related_values_count'])->toBe(5)
        ->and($data->firstWhere('id', $this->otherCategory->id)['related_values_count'])->toBe(2);
});

// ─── Authorization ────────────────────────────────────────────────────────────

test('non-admin cannot list related values', function () {
    $teacher = User::factory()->teacher()->create();
    $this->actingAs($teacher, 'sanctum');

    $this->getJson('/api/v1/admin/related-value-skills')->assertForbidden();
});

test('non-admin cannot create a related value', function () {
    $teacher = User::factory()->teacher()->create();
    $this->actingAs($teacher, 'sanctum');

    $this->postJson('/api/v1/admin/related-value-skills', [
        'category_id' => $this->category->id,
        'title'       => 'الأمانة',
        'type'        => 'قيمة',
    ])->assertForbidden();
});
