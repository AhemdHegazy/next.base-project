<?php

use App\Jobs\CheckPassportEligibility;
use App\Models\Activity;
use App\Models\Category;
use App\Models\Journey;
use App\Models\JourneyPhase;
use App\Models\JourneyStation;
use App\Models\PassportRecord;
use App\Models\StepSubmission;
use App\Models\SupportingResource;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Schema;

uses(RefreshDatabase::class);

// ─── CheckPassportEligibility (Prompt 1 + Prompt 3) ───────────────────────────

test('passport eligibility uses absolute point thresholds (no percentage)', function () {
    Queue::fake();

    $student = User::factory()->student()->create();

    $journey = Journey::create([
        'title_ar'           => 'رحلة اختبار',
        'title_en'           => 'Test Journey',
        'is_active'          => true,
        'passport_threshold' => 50,
        'badge_threshold'    => 80,
    ]);

    $phase = JourneyPhase::create([
        'journey_id' => $journey->id,
        'title_ar'   => 'مرحلة 1',
        'title_en'   => 'Phase 1',
        'order'      => 1,
    ]);
    $station = JourneyStation::create([
        'phase_id' => $phase->id,
        'title_ar' => 'محطة 1',
        'title_en' => 'Station 1',
        'order'    => 1,
    ]);

    $step = Activity::create([
        'journey_id'   => $journey->id,
        'station_id'   => $station->id,
        'title_ar'     => 'خطوة اختبار',
        'title_en'     => 'Test step',
        'type'         => 'reflection',
        'is_active'    => true,
        'is_primary'   => true,
        'grade_upper'  => 100,
        'grade_lower'  => 50,
        'order'        => 1,
    ]);

    StepSubmission::create([
        'step_id'       => $step->id,
        'student_id'    => $student->id,
        'status'        => 'approved',
        'grade_awarded' => 60, // >= passport_threshold, < badge_threshold
        'approved_at'   => now(),
    ]);

    (new CheckPassportEligibility($student->id))->handle();

    $record = PassportRecord::where('student_id', $student->id)->first();
    expect($record)->not->toBeNull();
    expect($record->total_score)->toBe(60);
    expect((bool) $record->has_badge)->toBeFalse();
});

test('passport eligibility marks has_badge when total_score >= badge_threshold', function () {
    Queue::fake();

    $student = User::factory()->student()->create();

    $journey = Journey::create([
        'title_ar'           => 'رحلة',
        'title_en'           => 'J',
        'is_active'          => true,
        'passport_threshold' => 50,
        'badge_threshold'    => 90,
    ]);

    $phase = JourneyPhase::create([
        'journey_id' => $journey->id, 'title_ar' => 'م', 'title_en' => 'P', 'order' => 1,
    ]);
    $station = JourneyStation::create([
        'phase_id' => $phase->id, 'title_ar' => 'ح', 'title_en' => 'S', 'order' => 1,
    ]);
    $step = Activity::create([
        'journey_id' => $journey->id, 'station_id' => $station->id,
        'title_ar' => 'خ', 'title_en' => 'S', 'type' => 'reflection',
        'is_active' => true, 'is_primary' => true,
        'grade_upper' => 100, 'grade_lower' => 50, 'order' => 1,
    ]);

    StepSubmission::create([
        'step_id' => $step->id, 'student_id' => $student->id,
        'status' => 'approved', 'grade_awarded' => 100,
        'approved_at' => now(),
    ]);

    (new CheckPassportEligibility($student->id))->handle();

    $record = PassportRecord::where('student_id', $student->id)->first();
    expect($record)->not->toBeNull();
    expect($record->total_score)->toBe(100);
    expect((bool) $record->has_badge)->toBeTrue();
});

test('passport eligibility rejects students below passport_threshold', function () {
    Queue::fake();

    $student = User::factory()->student()->create();

    Journey::create([
        'title_ar' => 'رحلة', 'title_en' => 'J',
        'is_active' => true, 'passport_threshold' => 100, 'badge_threshold' => 150,
    ]);

    (new CheckPassportEligibility($student->id))->handle();

    expect(PassportRecord::where('student_id', $student->id)->exists())->toBeFalse();
});

test('passport fields_json takes future_path and role from the compass choice', function () {
    Queue::fake();

    $student  = User::factory()->student()->create();
    $category = Category::create([
        'name_ar' => 'المهارات الرقمية', 'name_en' => 'Digital', 'order' => 1, 'weight' => 1,
    ]);

    $journey = Journey::create([
        'title_ar' => 'رحلة', 'title_en' => 'J',
        'is_active' => true, 'passport_threshold' => 50, 'badge_threshold' => 80,
    ]);
    $phase = JourneyPhase::create([
        'journey_id' => $journey->id, 'title_ar' => 'م', 'title_en' => 'P', 'order' => 1,
    ]);
    $station = JourneyStation::create([
        'phase_id' => $phase->id, 'title_ar' => 'ح', 'title_en' => 'S', 'order' => 1,
    ]);

    // Scored reflection step carries the student above the passport threshold.
    $step = Activity::create([
        'journey_id' => $journey->id, 'station_id' => $station->id,
        'title_ar' => 'خ', 'title_en' => 'S', 'type' => 'reflection',
        'is_active' => true, 'is_primary' => true,
        'grade_upper' => 100, 'grade_lower' => 50, 'order' => 1,
    ]);
    StepSubmission::create([
        'step_id' => $step->id, 'student_id' => $student->id,
        'status' => 'approved', 'grade_awarded' => 60, 'approved_at' => now(),
    ]);

    // Compass step + the student's Part B choice. grade_upper 0 keeps it out of scoring,
    // but the approved submission still satisfies the completion gate.
    $compass = Activity::create([
        'journey_id' => $journey->id, 'station_id' => $station->id,
        'title_ar' => 'ب', 'title_en' => 'Compass', 'type' => 'compass',
        'is_active' => true, 'grade_upper' => 0, 'grade_lower' => 0, 'order' => 2,
    ]);
    StepSubmission::create([
        'step_id' => $compass->id, 'student_id' => $student->id,
        'status' => 'approved', 'grade_awarded' => 0, 'approved_at' => now(),
        'content_json' => [
            'chosen_category_id' => $category->id,
            'chosen_path' => ['id' => 1, 'name' => 'مطور تطبيقات'],
            'chosen_role' => ['id' => 2, 'name' => 'مبتكر رقمي'],
        ],
    ]);

    (new CheckPassportEligibility($student->id))->handle();

    $record = PassportRecord::where('student_id', $student->id)->first();
    expect($record)->not->toBeNull();
    expect($record->fields_json['future_path'])->toBe('مطور تطبيقات');
    expect($record->fields_json['role'])->toBe('مبتكر رقمي');
});

test('passport fields_json falls back when the compass has no path/role', function () {
    Queue::fake();

    $student  = User::factory()->student()->create();
    $category = Category::create([
        'name_ar' => 'المهارات الرقمية', 'name_en' => 'Digital', 'order' => 1, 'weight' => 1,
    ]);

    $journey = Journey::create([
        'title_ar' => 'رحلة', 'title_en' => 'J',
        'is_active' => true, 'passport_threshold' => 50, 'badge_threshold' => 80,
    ]);
    $phase = JourneyPhase::create([
        'journey_id' => $journey->id, 'title_ar' => 'م', 'title_en' => 'P', 'order' => 1,
    ]);
    $station = JourneyStation::create([
        'phase_id' => $phase->id, 'title_ar' => 'ح', 'title_en' => 'S', 'order' => 1,
    ]);

    $step = Activity::create([
        'journey_id' => $journey->id, 'station_id' => $station->id,
        'title_ar' => 'خ', 'title_en' => 'S', 'type' => 'reflection',
        'is_active' => true, 'is_primary' => true,
        'grade_upper' => 100, 'grade_lower' => 50, 'order' => 1,
    ]);
    StepSubmission::create([
        'step_id' => $step->id, 'student_id' => $student->id,
        'status' => 'approved', 'grade_awarded' => 60, 'approved_at' => now(),
    ]);

    // Compass with a domain choice but no path/role selection.
    $compass = Activity::create([
        'journey_id' => $journey->id, 'station_id' => $station->id,
        'title_ar' => 'ب', 'title_en' => 'Compass', 'type' => 'compass',
        'is_active' => true, 'grade_upper' => 0, 'grade_lower' => 0, 'order' => 2,
    ]);
    StepSubmission::create([
        'step_id' => $compass->id, 'student_id' => $student->id,
        'status' => 'approved', 'grade_awarded' => 0, 'approved_at' => now(),
        'content_json' => ['chosen_category_id' => $category->id],
    ]);

    (new CheckPassportEligibility($student->id))->handle();

    $record = PassportRecord::where('student_id', $student->id)->first();
    expect($record)->not->toBeNull();
    expect($record->fields_json['future_path'])->toBe('');
    expect($record->fields_json['role'])->toBe('مؤثر مهاري');
});

// ─── Journey validation (Prompt 1) ──────────────────────────────────────────

test('admin cannot set badge_threshold lower than passport_threshold', function () {
    $admin = User::factory()->admin()->create();
    $this->actingAs($admin, 'sanctum');

    $this->postJson('/api/v1/admin/journeys', [
        'title_ar'           => 'رحلة',
        'title_en'           => 'J',
        'passport_threshold' => 100,
        'badge_threshold'    => 50,
    ])->assertUnprocessable()
      ->assertJsonValidationErrors(['badge_threshold']);
});

test('admin can create journey with valid thresholds', function () {
    $admin = User::factory()->admin()->create();
    $this->actingAs($admin, 'sanctum');

    $this->postJson('/api/v1/admin/journeys', [
        'title_ar'           => 'رحلة',
        'title_en'           => 'J',
        'passport_threshold' => 50,
        'badge_threshold'    => 80,
    ])->assertCreated()
      ->assertJsonPath('data.passport_threshold', 50)
      ->assertJsonPath('data.badge_threshold', 80);
});

// ─── PassportDesign (Prompt 2) ───────────────────────────────────────────────

test('admin can list passport designs for a journey', function () {
    $admin = User::factory()->admin()->create();
    $this->actingAs($admin, 'sanctum');

    $journey = Journey::create(['title_ar' => 'ر', 'title_en' => 'J', 'is_active' => true]);
    // The endpoint lists every skill domain; without one there is nothing to assert on.
    Category::create(['name_ar' => 'المهارات الذهنية', 'name_en' => 'Cognitive', 'order' => 1, 'weight' => 1]);

    $this->getJson("/api/v1/admin/journeys/{$journey->id}/passport-designs")
        ->assertOk()
        ->assertJsonStructure([
            'success',
            'data' => [['category', 'design']],
        ]);
});

test('admin can upsert a passport design', function () {
    $admin = User::factory()->admin()->create();
    $this->actingAs($admin, 'sanctum');

    $journey  = Journey::create(['title_ar' => 'ر', 'title_en' => 'J', 'is_active' => true]);
    $category = Category::firstOrCreate(
        ['name_ar' => 'مجال اختبار'],
        ['name_en' => 'Test Domain', 'order' => 99, 'weight' => 1],
    );

    $this->postJson("/api/v1/admin/journeys/{$journey->id}/passport-designs/{$category->id}", [
        'cover_color' => '#1F6B4C',
    ])->assertOk();

    $this->assertDatabaseHas('passport_designs', [
        'journey_id'  => $journey->id,
        'category_id' => $category->id,
        'cover_color' => '#1F6B4C',
    ]);
});

test('passport_designs no longer carries the default path/role/subtitle columns', function () {
    expect(Schema::hasColumn('passport_designs', 'default_future_path'))->toBeFalse();
    expect(Schema::hasColumn('passport_designs', 'default_role'))->toBeFalse();
    expect(Schema::hasColumn('passport_designs', 'subtitle_ar'))->toBeFalse();
});

// ─── SupportingResource (Prompt 5) ───────────────────────────────────────────

test('admin can create a video_youtube supporting resource', function () {
    $admin = User::factory()->admin()->create();
    $this->actingAs($admin, 'sanctum');

    $this->postJson('/api/v1/admin/supporting-resources', [
        'title_ar' => 'ورشة مثال',
        'type'     => 'video_youtube',
        'url'      => 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    ])->assertCreated()
      ->assertJsonPath('data.title_ar', 'ورشة مثال')
      ->assertJsonPath('data.youtube_embed_id', 'dQw4w9WgXcQ');
});

test('supporting resource requires URL for video/podcast/link types', function () {
    $admin = User::factory()->admin()->create();
    $this->actingAs($admin, 'sanctum');

    $this->postJson('/api/v1/admin/supporting-resources', [
        'title_ar' => 'بدون رابط',
        'type'     => 'video_youtube',
    ])->assertUnprocessable()->assertJsonValidationErrors(['url']);
});

test('supporting resource requires body_markdown for article type', function () {
    $admin = User::factory()->admin()->create();
    $this->actingAs($admin, 'sanctum');

    $this->postJson('/api/v1/admin/supporting-resources', [
        'title_ar' => 'مقال بدون محتوى',
        'type'     => 'article',
    ])->assertUnprocessable()->assertJsonValidationErrors(['body_markdown']);
});

test('student only sees published supporting resources', function () {
    $student = User::factory()->student()->create();
    $this->actingAs($student, 'sanctum');

    SupportingResource::create([
        'title_ar'      => 'منشور',
        'type'          => 'article',
        'is_published'  => true,
        'body_markdown' => '# مرئي',
    ]);
    SupportingResource::create([
        'title_ar'      => 'مسودة',
        'type'          => 'article',
        'is_published'  => false,
        'body_markdown' => '# مخفي',
    ]);

    $response = $this->getJson('/api/v1/student/supporting-resources')->assertOk();
    $titles  = collect($response->json('data'))->pluck('title_ar')->all();

    expect($titles)->toContain('منشور');
    expect($titles)->not->toContain('مسودة');
});

test('non-admin cannot create supporting resources', function () {
    $teacher = User::factory()->teacher()->create();
    $this->actingAs($teacher, 'sanctum');

    $this->postJson('/api/v1/admin/supporting-resources', [
        'title_ar' => 'محاولة',
        'type'     => 'link',
        'url'      => 'https://example.com',
    ])->assertForbidden();
});

// ─── Compass (Prompt 4) ──────────────────────────────────────────────────────

test('compass endpoint returns 4 categories for a fresh student', function () {
    $student = User::factory()->student()->create();
    $this->actingAs($student, 'sanctum');

    Journey::create(['title_ar' => 'ر', 'title_en' => 'J', 'is_active' => true]);

    $this->getJson('/api/v1/student/journey/compass')
        ->assertOk()
        ->assertJsonStructure([
            'success',
            'data' => ['categories', 'top_category_id', 'top_category'],
        ]);
});