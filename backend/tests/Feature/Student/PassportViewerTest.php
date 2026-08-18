<?php

use App\Models\Category;
use App\Models\Journey;
use App\Models\PassportDesign;
use App\Models\PassportRecord;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

/**
 * A student with an issued passport in a category, plus an optional design on the
 * active journey for that category. Returns [$student, $record, $category].
 */
function passportViewerContext(bool $withDesign = true): array
{
    $journey  = Journey::create(['title_ar' => 'رحلة', 'title_en' => 'J', 'is_active' => true]);
    $category = Category::firstOrCreate(
        ['name_ar' => 'المهارات الرقمية'],
        ['name_en' => 'Digital Skills', 'order' => 91, 'weight' => 1],
    );

    $student = User::factory()->student()->create(['name' => 'سارة المطيري']);
    $record  = PassportRecord::create([
        'student_id'       => $student->id,
        'category_id'      => $category->id,
        'score_percentage' => 88,
        'total_score'      => 88,
        'has_badge'        => true,
        'issued_at'        => now(),
        'fields_json'      => [
            'student_name' => 'سارة المطيري',
            'school'       => 'مدرسة النموذج',
            'city'         => 'الرياض',
            'domain'       => 'قيمة قديمة تُستبدل بالمجال',
            'role'         => 'مبتكر رقمي',
            'future_path'  => 'مطور تطبيقات',
        ],
    ]);

    if ($withDesign) {
        PassportDesign::create([
            'journey_id'       => $journey->id,
            'category_id'      => $category->id,
            'cover_color'      => '#5a1a24',
            'cover_image_path' => 'passports/design/cover.jpg',
            'inner_image_path' => 'passports/design/inner.jpg',
            'badge_image_path' => 'passports/design/badge.png',
            'field_positions'  => [
                ['key' => 'student_name', 'x' => 62.5, 'y' => 40, 'font_pct' => 3.2, 'color' => '#1a1a1a', 'align' => 'right', 'font' => 'amiri'],
                ['key' => 'future_path',  'x' => 30,   'y' => 60, 'font_pct' => 3.0, 'color' => '#222222', 'align' => 'right', 'font' => 'cairo'],
            ],
        ]);
    }

    return [$student, $record, $category];
}

test('student passport endpoint returns design + values with domain from the category', function () {
    [$student, , $category] = passportViewerContext();

    $res = $this->actingAs($student, 'sanctum')
        ->getJson('/api/v1/student/journey/passport')
        ->assertOk();

    // design block: three image urls + the field positions
    $res->assertJsonPath('data.design.inner_image_url', fn ($u) => is_string($u) && $u !== null)
        ->assertJsonPath('data.design.cover_color', '#5a1a24')
        ->assertJsonPath('data.design.field_positions.0.key', 'student_name')
        ->assertJsonPath('data.design.field_positions.1.font', 'cairo');

    expect($res->json('data.design.cover_image_url'))->not->toBeNull();
    expect($res->json('data.design.badge_image_url'))->not->toBeNull();
    expect($res->json('data.design.field_positions'))->toHaveCount(2);

    // values: domain resolves to the category name, not the stale fields_json value
    $res->assertJsonPath('data.values.student_name', 'سارة المطيري')
        ->assertJsonPath('data.values.domain', $category->name_ar)
        ->assertJsonPath('data.values.city', 'الرياض')
        ->assertJsonPath('data.values.future_path', 'مطور تطبيقات');
});

test('student passport endpoint returns null design but present values without a design', function () {
    [$student] = passportViewerContext(withDesign: false);

    $res = $this->actingAs($student, 'sanctum')
        ->getJson('/api/v1/student/journey/passport')
        ->assertOk();

    expect($res->json('data.design'))->toBeNull();
    $res->assertJsonPath('data.values.student_name', 'سارة المطيري')
        ->assertJsonPath('data.values.role', 'مبتكر رقمي');
});

test('public passport endpoint returns the same design + values', function () {
    [, $record, $category] = passportViewerContext();

    $res = $this->getJson("/api/v1/public/passport/{$record->uuid}")
        ->assertOk();

    $res->assertJsonPath('data.design.field_positions.0.key', 'student_name')
        ->assertJsonPath('data.design.cover_color', '#5a1a24')
        ->assertJsonPath('data.values.domain', $category->name_ar);

    expect($res->json('data.design.inner_image_url'))->not->toBeNull();
    expect($res->json('data.design.field_positions'))->toHaveCount(2);
});

test('public passport endpoint returns null design when none exists', function () {
    [, $record] = passportViewerContext(withDesign: false);

    $res = $this->getJson("/api/v1/public/passport/{$record->uuid}")
        ->assertOk();

    expect($res->json('data.design'))->toBeNull();
    $res->assertJsonPath('data.values.student_name', 'سارة المطيري');
});

test('student passport heals missing badge_path from another category design', function () {
    $journey = Journey::create(['title_ar' => 'رحلة', 'title_en' => 'J', 'is_active' => true]);
    $personal = Category::firstOrCreate(
        ['name_ar' => 'المهارات الشخصية'],
        ['name_en' => 'Personal', 'order' => 92, 'weight' => 1],
    );
    $digital = Category::firstOrCreate(
        ['name_ar' => 'المهارات الرقمية'],
        ['name_en' => 'Digital', 'order' => 91, 'weight' => 1],
    );

    // Chosen domain has a design but no badge image uploaded.
    PassportDesign::create([
        'journey_id'       => $journey->id,
        'category_id'      => $personal->id,
        'cover_color'      => '#111111',
        'cover_image_path' => 'passports/design/personal-cover.jpg',
        'badge_image_path' => null,
    ]);
    // Another domain on the same journey has a badge — used as fallback.
    PassportDesign::create([
        'journey_id'       => $journey->id,
        'category_id'      => $digital->id,
        'cover_color'      => '#222222',
        'badge_image_path' => 'passports/design/fallback-badge.png',
    ]);

    $student = User::factory()->student()->create();
    $record = PassportRecord::create([
        'student_id'       => $student->id,
        'category_id'      => $personal->id,
        'has_badge'        => true,
        'total_score'      => 100,
        'score_percentage' => 100,
        'issued_at'        => now(),
        'badge_path'       => null,
        'fields_json'      => ['student_name' => 'طالب', 'domain' => $personal->name_ar],
    ]);

    $this->actingAs($student, 'sanctum')
        ->getJson('/api/v1/student/journey/passport')
        ->assertOk()
        ->assertJsonPath('data.has_badge', true)
        ->assertJsonPath('data.badge_url', fn ($u) => is_string($u) && str_contains($u, 'fallback-badge.png'));

    expect($record->fresh()->badge_path)->toBe('passports/design/fallback-badge.png');
});
