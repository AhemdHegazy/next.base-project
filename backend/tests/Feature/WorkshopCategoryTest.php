<?php

use App\Models\Category;
use App\Models\SupportingResource;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

function makeDomain(string $nameAr, string $color = '#6366f1', int $order = 0): Category
{
    return Category::create([
        'name_ar' => $nameAr,
        'color'   => $color,
        'weight'  => 1,
        'order'   => $order,
    ]);
}

function makeCategorisedResource(array $overrides = []): SupportingResource
{
    return SupportingResource::create(array_merge([
        'title_ar'            => 'مادة تجريبية',
        'type'                => 'link',
        'url'                 => 'https://example.com',
        'is_published'        => true,
        'visible_to_students' => true,
        'visible_to_teachers' => true,
        'order'               => 0,
    ], $overrides));
}

test('admin can file enrichment material under a domain', function () {
    $domain = makeDomain('المهارات الرقمية', '#0ea5e9');
    $admin  = User::factory()->admin()->create();

    $this->actingAs($admin, 'sanctum')
        ->postJson('/api/v1/admin/supporting-resources', [
            'title_ar'    => 'مادة رقمية',
            'type'        => 'link',
            'url'         => 'https://example.com/d',
            'category_id' => $domain->id,
        ])
        ->assertCreated()
        ->assertJsonPath('data.category_id', $domain->id)
        ->assertJsonPath('data.category.name_ar', 'المهارات الرقمية')
        ->assertJsonPath('data.category.color', '#0ea5e9');

    $this->assertDatabaseHas('supporting_resources', [
        'title_ar'    => 'مادة رقمية',
        'category_id' => $domain->id,
    ]);
});

/**
 * The admin form posts multipart, so clearing the select sends '' rather than null.
 * Both must land as NULL — that is what puts the item in the "عام" folder.
 */
test('an empty category_id stores null rather than failing', function () {
    $admin = User::factory()->admin()->create();

    $this->actingAs($admin, 'sanctum')
        ->postJson('/api/v1/admin/supporting-resources', [
            'title_ar'    => 'مادة عامة',
            'type'        => 'link',
            'url'         => 'https://example.com/g',
            'category_id' => '',
        ])
        ->assertCreated()
        ->assertJsonPath('data.category_id', null)
        ->assertJsonPath('data.category', null);

    $this->assertDatabaseHas('supporting_resources', [
        'title_ar'    => 'مادة عامة',
        'category_id' => null,
    ]);
});

test('an unknown category_id is rejected', function () {
    $admin = User::factory()->admin()->create();

    $this->actingAs($admin, 'sanctum')
        ->postJson('/api/v1/admin/supporting-resources', [
            'title_ar'    => 'مادة خاطئة',
            'type'        => 'link',
            'url'         => 'https://example.com/x',
            'category_id' => 999999,
        ])
        ->assertStatus(422)
        ->assertJsonValidationErrors('category_id');
});

test('admin can clear the domain of an existing item', function () {
    $domain   = makeDomain('المهارات الذهنية');
    $resource = makeCategorisedResource(['category_id' => $domain->id]);
    $admin    = User::factory()->admin()->create();

    $this->actingAs($admin, 'sanctum')
        ->putJson("/api/v1/admin/supporting-resources/{$resource->id}", [
            'title_ar'    => $resource->title_ar,
            'type'        => 'link',
            'url'         => 'https://example.com',
            'category_id' => '',
        ])
        ->assertOk()
        ->assertJsonPath('data.category_id', null);

    expect($resource->fresh()->category_id)->toBeNull();
});

test('the student list carries the nested domain and every domain for the tabs', function () {
    $digital = makeDomain('المهارات الرقمية', '#0ea5e9', 1);
    $empty   = makeDomain('المهارات الاجتماعية', '#f59e0b', 2);

    makeCategorisedResource(['title_ar' => 'مادة رقمية', 'category_id' => $digital->id]);
    makeCategorisedResource(['title_ar' => 'مادة عامة']);

    $student  = User::factory()->student()->create();
    $response = $this->actingAs($student, 'sanctum')
        ->getJson('/api/v1/student/supporting-resources')
        ->assertOk();

    $items = collect($response->json('data.data'))->keyBy('title_ar');

    expect($items['مادة رقمية']['category']['name_ar'])->toBe('المهارات الرقمية')
        ->and($items['مادة رقمية']['category']['color'])->toBe('#0ea5e9')
        ->and($items['مادة عامة']['category_id'])->toBeNull()
        ->and($items['مادة عامة']['category'])->toBeNull();

    // Every domain ships, including the one with no material — its folder tab still renders.
    $names = collect($response->json('data.categories'))->pluck('name_ar')->all();
    expect($names)->toContain('المهارات الرقمية', 'المهارات الاجتماعية')
        ->and($response->json('data.categories'))->toHaveCount(2)
        ->and($empty->fresh())->not->toBeNull();
});

test('the teacher list carries the same domain payload', function () {
    $domain = makeDomain('المهارات الشخصية', '#a855f7');
    makeCategorisedResource(['title_ar' => 'مادة شخصية', 'category_id' => $domain->id]);

    $teacher  = User::factory()->teacher()->create();
    $response = $this->actingAs($teacher, 'sanctum')
        ->getJson('/api/v1/teacher/supporting-resources')
        ->assertOk();

    expect($response->json('data.data.0.category.name_ar'))->toBe('المهارات الشخصية')
        ->and(collect($response->json('data.categories'))->pluck('name_ar')->all())
        ->toContain('المهارات الشخصية');
});

/**
 * nullOnDelete, not cascade: retiring a domain must never take the admin's
 * enrichment material with it — the orphan falls back into "عام".
 */
test('deleting a domain orphans its material instead of deleting it', function () {
    $domain   = makeDomain('مجال مؤقت');
    $resource = makeCategorisedResource(['category_id' => $domain->id]);

    $domain->delete();

    $resource->refresh();

    expect($resource->exists)->toBeTrue()
        ->and($resource->category_id)->toBeNull();
});
