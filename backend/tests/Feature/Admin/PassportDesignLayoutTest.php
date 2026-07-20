<?php

use App\Models\Category;
use App\Models\Journey;
use App\Models\PassportDesign;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

uses(RefreshDatabase::class);

/**
 * Set up an authenticated admin + an active journey + a domain, and return them.
 */
function passportLayoutContext(): array
{
    $admin = User::factory()->admin()->create();
    test()->actingAs($admin, 'sanctum');

    $journey  = Journey::create(['title_ar' => 'ر', 'title_en' => 'J', 'is_active' => true]);
    $category = Category::firstOrCreate(
        ['name_ar' => 'مجال التصميم'],
        ['name_en' => 'Design Domain', 'order' => 77, 'weight' => 1],
    );

    return [$admin, $journey, $category];
}

test('upsert persists inner_image and field_positions', function () {
    Storage::fake('public');
    [, $journey, $category] = passportLayoutContext();

    $positions = [
        ['key' => 'student_name', 'x' => 62.5, 'y' => 40, 'font_pct' => 3.2, 'color' => '#1a1a1a', 'align' => 'right', 'font' => 'amiri'],
        ['key' => 'role',         'x' => 30,   'y' => 55, 'font_pct' => 3.0, 'color' => '#222222', 'align' => 'center', 'font' => 'cairo'],
    ];

    $this->post("/api/v1/admin/journeys/{$journey->id}/passport-designs/{$category->id}", [
        'cover_color'     => '#1F6B4C',
        'inner_image'     => UploadedFile::fake()->image('inner.jpg', 1400, 990),
        'field_positions' => json_encode($positions), // arrives as a JSON string in multipart, like the SPA sends it
    ])->assertOk()
      ->assertJsonPath('data.field_positions.0.key', 'student_name')
      ->assertJsonPath('data.field_positions.1.font', 'cairo');

    $design = PassportDesign::where('journey_id', $journey->id)
        ->where('category_id', $category->id)
        ->first();

    expect($design)->not->toBeNull();
    expect($design->inner_image_path)->not->toBeNull();
    expect(Storage::disk('public')->exists($design->inner_image_path))->toBeTrue();
    expect($design->field_positions)->toHaveCount(2);
    expect($design->field_positions[0]['key'])->toBe('student_name');
    expect((float) $design->field_positions[0]['x'])->toBe(62.5);
    expect($design->field_positions[1]['align'])->toBe('center');
});

test('upsert rejects an out-of-range field position', function () {
    Storage::fake('public');
    [, $journey, $category] = passportLayoutContext();

    $positions = [
        ['key' => 'student_name', 'x' => 150, 'y' => 40, 'font_pct' => 3.2], // x out of 0..100
    ];

    $this->post("/api/v1/admin/journeys/{$journey->id}/passport-designs/{$category->id}", [
        'field_positions' => json_encode($positions),
    ])->assertUnprocessable()
      ->assertJsonValidationErrors(['field_positions.0.x']);
});

test('upsert rejects an unknown field key', function () {
    Storage::fake('public');
    [, $journey, $category] = passportLayoutContext();

    $positions = [
        ['key' => 'nonsense', 'x' => 10, 'y' => 10, 'font_pct' => 3],
    ];

    $this->post("/api/v1/admin/journeys/{$journey->id}/passport-designs/{$category->id}", [
        'field_positions' => json_encode($positions),
    ])->assertUnprocessable()
      ->assertJsonValidationErrors(['field_positions.0.key']);
});

test('index returns inner_image_url and field_positions for a category', function () {
    Storage::fake('public');
    [, $journey, $category] = passportLayoutContext();

    $this->post("/api/v1/admin/journeys/{$journey->id}/passport-designs/{$category->id}", [
        'inner_image'     => UploadedFile::fake()->image('inner.jpg', 1400, 990),
        'field_positions' => json_encode([
            ['key' => 'domain', 'x' => 50, 'y' => 20, 'font_pct' => 4, 'align' => 'center', 'font' => 'tajawal'],
        ]),
    ])->assertOk();

    $res = $this->getJson("/api/v1/admin/journeys/{$journey->id}/passport-designs")->assertOk();

    $entry = collect($res->json('data'))->firstWhere('category.id', $category->id);
    expect($entry)->not->toBeNull();
    expect($entry['design']['inner_image_url'])->not->toBeNull();
    expect($entry['design']['field_positions'])->toHaveCount(1);
    expect($entry['design']['field_positions'][0]['key'])->toBe('domain');
});

test('deleting the inner image nulls inner_image_path', function () {
    Storage::fake('public');
    [, $journey, $category] = passportLayoutContext();

    $this->post("/api/v1/admin/journeys/{$journey->id}/passport-designs/{$category->id}", [
        'inner_image' => UploadedFile::fake()->image('inner.jpg', 1400, 990),
    ])->assertOk();

    $design = PassportDesign::where('journey_id', $journey->id)
        ->where('category_id', $category->id)->first();
    expect($design->inner_image_path)->not->toBeNull();

    $this->deleteJson("/api/v1/admin/journeys/{$journey->id}/passport-designs/{$category->id}/image/inner")
        ->assertOk();

    expect($design->fresh()->inner_image_path)->toBeNull();
});

test('preview returns a real pdf and creates no passport record', function () {
    Storage::fake('public');
    [, $journey, $category] = passportLayoutContext();

    // A design with an inner image + placed fields so the real image-overlay path renders.
    $this->post("/api/v1/admin/journeys/{$journey->id}/passport-designs/{$category->id}", [
        'inner_image'     => UploadedFile::fake()->image('inner.jpg', 1400, 990),
        'field_positions' => json_encode([
            ['key' => 'student_name', 'x' => 62.5, 'y' => 40, 'font_pct' => 3.2, 'align' => 'right', 'font' => 'amiri'],
            ['key' => 'future_path',  'x' => 30,   'y' => 60, 'font_pct' => 3.0, 'align' => 'right', 'font' => 'amiri'],
        ]),
    ])->assertOk();

    $res = $this->post("/api/v1/admin/journeys/{$journey->id}/passport-designs/{$category->id}/preview", [
        'student_name' => 'سارة المطيري',
        'school'       => 'مدرسة النموذج',
        'city'         => 'الرياض',
        'role'         => 'مبتكر رقمي',
        'future_path'  => 'مطور تطبيقات',
        'total_score'  => 87,
    ]);

    $res->assertOk();
    expect($res->headers->get('Content-Type'))->toContain('application/pdf');
    expect(str_starts_with($res->getContent(), '%PDF'))->toBeTrue();
    expect(strlen($res->getContent()))->toBeGreaterThan(1000);

    $this->assertDatabaseCount('passport_records', 0);
});

test('preview 404s when the category has no design', function () {
    [, $journey, $category] = passportLayoutContext();

    $this->post("/api/v1/admin/journeys/{$journey->id}/passport-designs/{$category->id}/preview", [
        'student_name' => 'بدون تصميم',
    ])->assertNotFound();
});
