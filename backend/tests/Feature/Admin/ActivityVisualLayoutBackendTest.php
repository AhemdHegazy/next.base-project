<?php

use App\Domain\Journey\ActivityConfig;
use App\Models\Activity;
use App\Models\ActivityVisualLayout;
use App\Models\Category;
use App\Models\Journey;
use App\Models\JourneyPhase;
use App\Models\JourneyStation;
use App\Models\TeacherStudent;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

uses(RefreshDatabase::class);

function visualLayoutContext(string $type = 'reflection_space', array $config = []): array
{
    $admin = User::factory()->admin()->create();
    $student = User::factory()->student()->create();
    $teacher = User::factory()->teacher()->create();
    TeacherStudent::create(['teacher_id' => $teacher->id, 'student_id' => $student->id]);

    $journey = Journey::create(['title_ar' => 'رحلة', 'title_en' => 'Journey', 'is_active' => true]);
    $phase = JourneyPhase::create(['journey_id' => $journey->id, 'title_ar' => 'مرحلة', 'title_en' => 'Phase', 'order' => 1]);
    $station = JourneyStation::create(['phase_id' => $phase->id, 'title_ar' => 'محطة', 'title_en' => 'Station', 'order' => 1]);
    $activity = Activity::create([
        'journey_id' => $journey->id,
        'phase_id' => $phase->id,
        'station_id' => $station->id,
        'title_ar' => 'نشاط بصري',
        'title_en' => 'Visual activity',
        'type' => $type,
        'config_json' => $config,
        'is_active' => true,
        'is_primary' => false,
        'grade_upper' => 10,
        'grade_lower' => 5,
        'order' => 1,
    ]);

    return compact('admin', 'student', 'teacher', 'journey', 'phase', 'station', 'activity');
}

function visualLayout(array $overrides = [], array $elementOverrides = []): array
{
    $element = array_merge([
        'id' => 'el_text_1',
        'type' => 'textarea',
        'binding' => ['kind' => 'content', 'field' => 'text'],
        'x' => 10,
        'y' => 12,
        'width' => 30,
        'height' => 18,
        'z_index' => 1,
        'placeholder_ar' => 'اكتب هنا',
        'accessible_label_ar' => 'إجابة النشاط',
        'required' => true,
        'min_length' => 0,
        'max_length' => 50000,
        'text_align' => 'right',
        'font_size' => 16,
        'visible_when' => ['not_started', 'in_progress'],
        'readonly_when' => ['submitted', 'approved'],
        'style' => ['color' => '#111111'],
        'settings' => [],
    ], $elementOverrides);

    return array_merge([
        'schema_version' => 1,
        'aspect_ratio' => 1.7778,
        'image_fit' => 'contain',
        'pending_effect' => 'none',
        'overlay_opacity' => 0,
        'elements' => [$element],
        'settings' => ['coordinate_mode' => 'physical_percent'],
    ], $overrides);
}

function putVisualLayout(Activity $activity, array $layout)
{
    return test()->putJson("/api/v1/admin/activities/{$activity->id}/visual-layout", ['layout' => $layout]);
}

test('an activity can have only one visual layout', function () {
    ['admin' => $admin, 'activity' => $activity] = visualLayoutContext();
    $this->actingAs($admin, 'sanctum');

    putVisualLayout($activity, visualLayout())->assertOk();
    putVisualLayout($activity, visualLayout(['overlay_opacity' => 25]))->assertOk();

    expect(ActivityVisualLayout::where('activity_id', $activity->id)->count())->toBe(1)
        ->and($activity->visualLayout()->first()->overlay_opacity)->toBe(25);
});

test('activity without layout returns visual_layout null in student payload', function () {
    ['student' => $student, 'activity' => $activity] = visualLayoutContext();
    $this->actingAs($student, 'sanctum');

    $this->getJson("/api/v1/student/journey/steps/{$activity->id}")
        ->assertOk()
        ->assertJsonPath('data.activity.visual_layout', null);
});

test('valid layout create and update return the normalized resource', function () {
    ['admin' => $admin, 'activity' => $activity] = visualLayoutContext();
    $this->actingAs($admin, 'sanctum');

    putVisualLayout($activity, visualLayout())
        ->assertOk()
        ->assertJsonPath('data.schema_version', 1)
        ->assertJsonPath('data.elements.0.binding.field', 'text');

    putVisualLayout($activity, visualLayout(['pending_effect' => 'grayscale'], ['x' => 20]))
        ->assertOk()
        ->assertJsonPath('data.pending_effect', 'grayscale')
        ->assertJsonPath('data.elements.0.x', 20);
});

test('schema and element validation rejects unsafe layouts', function (Closure $layoutFactory, string $errorKey) {
    ['admin' => $admin, 'activity' => $activity] = visualLayoutContext();
    $this->actingAs($admin, 'sanctum');

    putVisualLayout($activity, $layoutFactory())
        ->assertUnprocessable()
        ->assertJsonValidationErrors([$errorKey]);
})->with([
    'invalid schema version' => [fn () => visualLayout(['schema_version' => 99]), 'schema_version'],
    'invalid element type' => [fn () => visualLayout([], ['type' => 'iframe']), 'elements.0.type'],
    'x below zero' => [fn () => visualLayout([], ['x' => -1]), 'elements.0.x'],
    'x above 100' => [fn () => visualLayout([], ['x' => 101]), 'elements.0.x'],
    'width invalid' => [fn () => visualLayout([], ['width' => 0]), 'elements.0.width'],
    'height invalid' => [fn () => visualLayout([], ['height' => 0]), 'elements.0.height'],
    'rectangle outside canvas' => [fn () => visualLayout([], ['x' => 90, 'width' => 20]), 'elements.0.width'],
    'unsafe html' => [fn () => visualLayout([], ['placeholder_ar' => '<script>alert(1)</script>']), 'layout.elements.0.placeholder_ar'],
    'unsupported style key' => [fn () => visualLayout([], ['style' => ['position' => 'fixed']]), 'elements.0.style.position'],
]);

test('duplicate element ids and element count limits are rejected', function () {
    ['admin' => $admin, 'activity' => $activity] = visualLayoutContext();
    $this->actingAs($admin, 'sanctum');

    $layout = visualLayout();
    $layout['elements'][] = $layout['elements'][0];
    putVisualLayout($activity, $layout)
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['elements.1.id']);

    $tooMany = visualLayout(['elements' => []]);
    for ($i = 0; $i < ActivityVisualLayout::MAX_ELEMENTS + 1; $i++) {
        $tooMany['elements'][] = visualLayout([], ['id' => 'el_'.$i])['elements'][0];
    }

    putVisualLayout($activity, $tooMany)
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['elements']);
});

test('json size limit is rejected', function () {
    ['admin' => $admin, 'activity' => $activity] = visualLayoutContext();
    $this->actingAs($admin, 'sanctum');

    $layout = visualLayout(['settings' => ['notes' => str_repeat('x', ActivityVisualLayout::MAX_JSON_BYTES + 1)]]);

    putVisualLayout($activity, $layout)
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['layout']);
});

test('reflection bindings are allow-listed', function () {
    ['admin' => $admin, 'activity' => $activity] = visualLayoutContext('reflection');
    $this->actingAs($admin, 'sanctum');

    putVisualLayout($activity, visualLayout([], ['binding' => ['kind' => 'content', 'field' => 'text']]))
        ->assertOk();

    putVisualLayout($activity, visualLayout([], ['binding' => ['kind' => 'content', 'field' => 'other']]))
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['elements.0.binding']);
});

test('guided-reading binding must use a configured stable category id', function () {
    $category = Category::create(['name_ar' => 'مجال القراءة', 'name_en' => 'Reading', 'order' => 1, 'weight' => 1]);
    $other = Category::create(['name_ar' => 'مجال آخر', 'name_en' => 'Other', 'order' => 2, 'weight' => 1]);
    ['admin' => $admin, 'activity' => $activity] = visualLayoutContext('guided_reading', [
        'prompts' => [['category_id' => $category->id, 'prompt_ar' => 'سؤال']],
    ]);
    $this->actingAs($admin, 'sanctum');

    putVisualLayout($activity, visualLayout([], [
        'binding' => ['kind' => 'guided_reading_response', 'category_id' => $category->id, 'field' => 'reflection'],
    ]))->assertOk();

    putVisualLayout($activity, visualLayout([], [
        'binding' => ['kind' => 'guided_reading_response', 'category_id' => $other->id, 'field' => 'reflection'],
    ]))->assertUnprocessable()
      ->assertJsonValidationErrors(['elements.0.binding.category_id']);
});

test('attendance and assessment bindings are read-only action bindings', function () {
    ['admin' => $admin, 'activity' => $attendance] = visualLayoutContext('attendance');
    $this->actingAs($admin, 'sanctum');

    putVisualLayout($attendance, visualLayout([], [
        'type' => 'attendance_status',
        'binding' => ['kind' => 'attendance_status'],
    ]))->assertOk();

    putVisualLayout($attendance, visualLayout([], [
        'type' => 'textarea',
        'binding' => ['kind' => 'content', 'field' => 'text'],
    ]))->assertUnprocessable()
      ->assertJsonValidationErrors(['elements.0.binding']);

    ['activity' => $assessment] = visualLayoutContext('assessment_pre', ['assessment_id' => 1, 'assessment_type' => 'pre']);
    putVisualLayout($assessment, visualLayout([], [
        'type' => 'assessment_action',
        'binding' => ['kind' => 'assessment_action'],
    ]))->assertOk();
});

test('cross-activity bindings are rejected', function () {
    $category = Category::create(['name_ar' => 'مجال', 'name_en' => 'Domain', 'order' => 1, 'weight' => 1]);
    $other = Category::create(['name_ar' => 'آخر', 'name_en' => 'Other', 'order' => 2, 'weight' => 1]);
    ['admin' => $admin, 'activity' => $first] = visualLayoutContext('guided_reading', [
        'prompts' => [['category_id' => $category->id, 'prompt_ar' => 'سؤال']],
    ]);
    ['activity' => $second] = visualLayoutContext('guided_reading', [
        'prompts' => [['category_id' => $other->id, 'prompt_ar' => 'سؤال آخر']],
    ]);
    $this->actingAs($admin, 'sanctum');

    putVisualLayout($second, visualLayout([], [
        'binding' => ['kind' => 'guided_reading_response', 'category_id' => $category->id, 'field' => 'questions'],
    ]))->assertUnprocessable()
      ->assertJsonValidationErrors(['elements.0.binding.category_id']);
});

test('admin endpoints require admin role and block students', function () {
    ['admin' => $admin, 'student' => $student, 'activity' => $activity] = visualLayoutContext();

    $this->putJson("/api/v1/admin/activities/{$activity->id}/visual-layout", ['layout' => visualLayout()])
        ->assertUnauthorized();

    $this->actingAs($student, 'sanctum')
        ->putJson("/api/v1/admin/activities/{$activity->id}/visual-layout", ['layout' => visualLayout()])
        ->assertForbidden();

    $this->actingAs($admin, 'sanctum')
        ->putJson("/api/v1/admin/activities/{$activity->id}/visual-layout", ['layout' => visualLayout()])
        ->assertOk();
});

test('background upload validates mime, stores safely, replaces and removes files', function () {
    Storage::fake('public');
    ['admin' => $admin, 'activity' => $activity] = visualLayoutContext();
    $this->actingAs($admin, 'sanctum');

    $this->post("/api/v1/admin/activities/{$activity->id}/visual-layout/background", [
        'background_image' => UploadedFile::fake()->create('bad.txt', 10, 'text/plain'),
    ])->assertUnprocessable()
      ->assertJsonPath('error.details.background_image.0', 'The background must be a valid image file.');

    $this->post("/api/v1/admin/activities/{$activity->id}/visual-layout/background", [
        'background_image' => UploadedFile::fake()->image('background.jpg', 1200, 675),
    ])->assertOk()
      ->assertJsonPath('data.aspect_ratio', 1.7778);

    $layout = $activity->fresh()->visualLayout;
    $firstPath = $layout->background_image_path;
    expect($firstPath)->not->toBeNull()
        ->and($firstPath)->not->toContain('\\')
        ->and(Storage::disk('public')->exists($firstPath))->toBeTrue();

    $this->post("/api/v1/admin/activities/{$activity->id}/visual-layout/background", [
        'background_image' => UploadedFile::fake()->image('background.webp', 1600, 900),
    ])->assertOk();

    $secondPath = $activity->fresh()->visualLayout->background_image_path;
    expect($secondPath)->not->toBe($firstPath)
        ->and(Storage::disk('public')->exists($secondPath))->toBeTrue()
        ->and(Storage::disk('public')->exists($firstPath))->toBeFalse();

    $this->deleteJson("/api/v1/admin/activities/{$activity->id}/visual-layout/background")
        ->assertOk()
        ->assertJsonPath('data.background_image_url', null);

    expect(Storage::disk('public')->exists($secondPath))->toBeFalse();
});

test('oversized image is rejected', function () {
    Storage::fake('public');
    ['admin' => $admin, 'activity' => $activity] = visualLayoutContext();
    $this->actingAs($admin, 'sanctum');

    $this->post("/api/v1/admin/activities/{$activity->id}/visual-layout/background", [
        'background_image' => UploadedFile::fake()->image('huge.jpg', 1200, 675)->size(7000),
    ])->assertUnprocessable()
      ->assertJsonPath('error.details.background_image.0', 'The background image must not exceed 6 MB.');
});

test('reset layout and activity deletion clean storage', function () {
    Storage::fake('public');
    ['admin' => $admin, 'activity' => $activity] = visualLayoutContext();
    $this->actingAs($admin, 'sanctum');

    $this->post("/api/v1/admin/activities/{$activity->id}/visual-layout/background", [
        'background_image' => UploadedFile::fake()->image('background.jpg', 1200, 675),
    ])->assertOk();
    $path = $activity->fresh()->visualLayout->background_image_path;

    $this->deleteJson("/api/v1/admin/activities/{$activity->id}/visual-layout")->assertOk();
    expect(ActivityVisualLayout::where('activity_id', $activity->id)->exists())->toBeFalse()
        ->and(Storage::disk('public')->exists($path))->toBeFalse();

    $this->post("/api/v1/admin/activities/{$activity->id}/visual-layout/background", [
        'background_image' => UploadedFile::fake()->image('background.jpg', 1200, 675),
    ])->assertOk();
    $path = $activity->fresh()->visualLayout->background_image_path;

    $activity->delete();
    expect(ActivityVisualLayout::where('activity_id', $activity->id)->exists())->toBeFalse()
        ->and(Storage::disk('public')->exists($path))->toBeFalse();
});

test('student payload exposes public url only and passive gets do not create layouts', function () {
    Storage::fake('public');
    ['admin' => $admin, 'student' => $student, 'activity' => $activity] = visualLayoutContext();
    $this->actingAs($admin, 'sanctum');
    putVisualLayout($activity, visualLayout())->assertOk();
    $this->post("/api/v1/admin/activities/{$activity->id}/visual-layout/background", [
        'background_image' => UploadedFile::fake()->image('background.jpg', 1200, 675),
    ])->assertOk();

    $this->actingAs($student, 'sanctum');
    $this->getJson("/api/v1/student/journey/steps/{$activity->id}")
        ->assertOk()
        ->assertJsonPath('data.activity.visual_layout.schema_version', 1)
        ->assertJsonMissingPath('data.activity.visual_layout.background_image_path')
        ->assertJsonMissingPath('data.activity.visual_layout.background_image_original_name');

    $payload = $this->getJson("/api/v1/student/journey/steps/{$activity->id}")->json('data.activity.visual_layout');
    expect($payload['background_image_url'])->toStartWith('/storage/');

    $plain = visualLayoutContext()['activity'];
    $this->getJson("/api/v1/student/journey/steps/{$plain->id}")->assertOk();
    expect(ActivityVisualLayout::where('activity_id', $plain->id)->exists())->toBeFalse();
});

test('ActivityConfig behavior remains unchanged for existing activity business config', function () {
    expect(ActivityConfig::normalize('reflection_space', ['prompt_ar' => 'سؤال']))
        ->toBe(['subtype' => 'space', 'prompt_ar' => 'سؤال', 'prompt_en' => ''])
        ->and(ActivityConfig::normalize('knowledge_map', ['require_related_value' => true])['require_related_value'])
        ->toBeTrue();
});
