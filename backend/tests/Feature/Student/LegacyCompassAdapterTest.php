<?php

use App\Domain\Journey\Compass\LegacyCompassAdapter;
use App\Models\Activity;
use App\Models\Category;
use App\Models\Journey;
use App\Models\JourneyPhase;
use App\Models\JourneyStation;
use App\Models\Skill;
use App\Models\StepSubmission;
use App\Models\TeacherStudent;
use App\Models\User;
use Database\Seeders\AssessmentCategoriesSeeder;
use Database\Seeders\AssessmentSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

/**
 * Guards the read-time upcast of pre-`f15afa9` compass submissions, which
 * otherwise rendered «—» for every field — approved, graded student work
 * displaying as blank.
 *
 * @see App\Domain\Journey\Compass\LegacyCompassAdapter
 */
beforeEach(function () {
    $this->seed(AssessmentSeeder::class);
    $this->seed(AssessmentCategoriesSeeder::class);

    $this->digital = Category::where('name_ar', 'المهارات الرقمية')->first();

    $this->skillA = Skill::create(['name_ar' => 'الإبداع والابتكار', 'name_en' => 'Creativity']);
    $this->skillB = Skill::create(['name_ar' => 'التعلم الرقمي', 'name_en' => 'Digital learning']);

    $this->journey = Journey::create([
        'title_ar' => 'رحلة المؤثر المهاري', 'title_en' => 'Journey', 'is_active' => true,
    ]);
    $phase = JourneyPhase::create([
        'journey_id' => $this->journey->id, 'title_ar' => 'المرحلة', 'title_en' => 'Phase', 'order' => 1,
    ]);
    $station = JourneyStation::create([
        'phase_id' => $phase->id, 'title_ar' => 'محطة', 'title_en' => 'Station', 'order' => 1,
    ]);

    $this->compassStep = Activity::create([
        'journey_id' => $this->journey->id, 'phase_id' => $phase->id, 'station_id' => $station->id,
        'title_ar' => 'البوصلة المهارية', 'title_en' => 'Compass', 'type' => 'compass',
        'is_active' => true, 'grade_upper' => 10, 'grade_lower' => 7, 'order' => 1,
    ]);

    $this->teacher = User::factory()->teacher()->create();
    $this->student = User::factory()->student()->create();
    TeacherStudent::create(['teacher_id' => $this->teacher->id, 'student_id' => $this->student->id]);
});

/** The exact shape written by the pre-`f15afa9` controller. */
function legacyCompassContent($skillA, $skillB, $category): array
{
    return [
        'skills' => [
            [
                'skill_id' => $skillA->id,
                'skill_name_ar' => $skillA->name_ar,
                'current_level_label' => 'متوسط',
                'action_plan' => 'سأتدرب أسبوعياً على حل المشكلات.',
            ],
            [
                'skill_id' => $skillB->id,
                'skill_name_ar' => $skillB->name_ar,
                'current_level_label' => 'مرتفع',
                'action_plan' => 'سأنشئ مشروعاً رقمياً صغيراً.',
            ],
        ],
        'chosen_category_id' => $category->id,
        'top_category_id' => $category->id,
    ];
}

/** Creates an approved legacy compass submission for the student. */
function legacyCompassSubmission($test): StepSubmission
{
    return StepSubmission::create([
        'step_id' => $test->compassStep->id,
        'student_id' => $test->student->id,
        'status' => 'approved',
        'content_json' => legacyCompassContent($test->skillA, $test->skillB, $test->digital),
        'grade_awarded' => 10,
        'approved_by' => $test->teacher->id,
        'approved_at' => now(),
        'teacher_note_ar' => 'عمل ممتاز',
    ]);
}

// ─── Unit: adapter behaviour ──────────────────────────────────────────────────

test('null content passes through untouched', function () {
    expect(LegacyCompassAdapter::upcast(null))->toBeNull();
});

test('a modern submission is returned byte-for-byte unchanged', function () {
    $modern = [
        '_type' => 'compass',
        'top_performing_categories' => [['id' => 1, 'name' => 'المهارات الرقمية']],
        'skills_drawn_to' => [['id' => 3, 'name' => 'الإبداع والابتكار']],
        'skills_actually_applied' => [],
        'skills_with_impact' => [],
        'chosen_category_id' => 1,
        'chosen_category_name' => 'المهارات الرقمية',
        'chosen_path' => ['id' => 42, 'name' => 'مطور تطبيقات'],
        'chosen_role' => null,
        'top_category_id' => 1,
    ];

    expect(LegacyCompassAdapter::upcast($modern))->toBe($modern);
    expect(LegacyCompassAdapter::isLegacy($modern))->toBeFalse();
});

test('a modern submission with empty Part-A collections is still not treated as legacy', function () {
    // Regression guard: emptiness must never be the legacy signal — only the
    // absence of the modern keys combined with a `skills` key is.
    $modern = [
        '_type' => 'compass',
        'top_performing_categories' => [],
        'skills_drawn_to' => [],
        'skills_actually_applied' => [],
        'skills_with_impact' => [],
        'chosen_category_id' => 1,
    ];

    expect(LegacyCompassAdapter::isLegacy($modern))->toBeFalse();
    expect(LegacyCompassAdapter::upcast($modern))->toBe($modern);
});

test('the legacy shape is detected and stamped', function () {
    $legacy = legacyCompassContent($this->skillA, $this->skillB, $this->digital);

    expect(LegacyCompassAdapter::isLegacy($legacy))->toBeTrue();

    $out = LegacyCompassAdapter::upcast($legacy);

    expect($out['_legacy'])->toBeTrue();
    expect($out['_legacy_schema'])->toBe('skills_v1');
    expect($out['_type'])->toBe('compass');
});

test('every original legacy value is preserved', function () {
    $legacy = legacyCompassContent($this->skillA, $this->skillB, $this->digital);
    $out = LegacyCompassAdapter::upcast($legacy);

    // The raw `skills` array survives verbatim, action plans included.
    expect($out['skills'])->toBe($legacy['skills']);
    expect($out['skills'][0]['action_plan'])->toBe('سأتدرب أسبوعياً على حل المشكلات.');
    expect($out['skills'][1]['current_level_label'])->toBe('مرتفع');
    expect($out['chosen_category_id'])->toBe($this->digital->id);
    expect($out['top_category_id'])->toBe($this->digital->id);
});

test('legacy skills map onto skills_drawn_to', function () {
    $out = LegacyCompassAdapter::upcast(
        legacyCompassContent($this->skillA, $this->skillB, $this->digital)
    );

    expect($out['skills_drawn_to'])->toBe([
        ['id' => $this->skillA->id, 'name' => 'الإبداع والابتكار'],
        ['id' => $this->skillB->id, 'name' => 'التعلم الرقمي'],
    ]);
});

test('no impact, path or role data is invented', function () {
    $out = LegacyCompassAdapter::upcast(
        legacyCompassContent($this->skillA, $this->skillB, $this->digital)
    );

    // `skills_v1` had no field for any of these. Fabricating them would put
    // words in the student's mouth; the UI labels them «غير مسجّل في النموذج السابق».
    expect($out['skills_actually_applied'])->toBe([]);
    expect($out['skills_with_impact'])->toBe([]);
    expect($out['chosen_path'])->toBeNull();
    expect($out['chosen_role'])->toBeNull();
});

test('the chosen category name is resolved from the database, not guessed', function () {
    $out = LegacyCompassAdapter::upcast(
        legacyCompassContent($this->skillA, $this->skillB, $this->digital)
    );

    expect($out['chosen_category_name'])->toBe('المهارات الرقمية');
    expect($out['top_performing_categories'])->toBe([
        ['id' => $this->digital->id, 'name' => 'المهارات الرقمية'],
    ]);
});

test('an unresolvable category leaves the field empty rather than guessing', function () {
    $out = LegacyCompassAdapter::upcast([
        'skills' => [],
        'chosen_category_id' => 999999,
        'top_category_id' => 999999,
    ]);

    expect($out['chosen_category_name'])->toBeNull();
    expect($out['top_performing_categories'])->toBe([]);
});

test('a non-compass step is never upcast even if it carries a skills key', function () {
    $content = ['skills' => [['skill_id' => 1, 'skill_name_ar' => 'x']]];

    expect(LegacyCompassAdapter::upcastFor('skill_plan', $content))->toBe($content);
    expect(LegacyCompassAdapter::upcastFor('compass', $content))->toHaveKey('_legacy');
});

// ─── Integration: read endpoints ──────────────────────────────────────────────

test('the student step endpoint upcasts a legacy submission', function () {
    legacyCompassSubmission($this);
    $this->actingAs($this->student, 'sanctum');

    $this->getJson("/api/v1/student/journey/steps/{$this->compassStep->id}")
        ->assertOk()
        ->assertJsonPath('data.submission.content_json._legacy', true)
        ->assertJsonPath('data.submission.content_json.skills_drawn_to.0.name', 'الإبداع والابتكار')
        ->assertJsonPath('data.submission.content_json.skills_with_impact', [])
        ->assertJsonPath('data.submission.content_json.chosen_path', null);
});

test('the student submission endpoint upcasts a legacy submission', function () {
    legacyCompassSubmission($this);
    $this->actingAs($this->student, 'sanctum');

    $this->getJson("/api/v1/student/journey/steps/{$this->compassStep->id}/submission")
        ->assertOk()
        ->assertJsonPath('data.content_json._legacy', true)
        ->assertJsonPath('data.content_json.chosen_category_name', 'المهارات الرقمية');
});

test('the facilitator submission endpoint upcasts a legacy submission', function () {
    $sub = legacyCompassSubmission($this);
    $this->actingAs($this->teacher, 'sanctum');

    $this->getJson("/api/v1/teacher/journey/submissions/{$sub->id}")
        ->assertOk()
        ->assertJsonPath('data.submission.content_json._legacy', true)
        ->assertJsonPath('data.submission.content_json.skills_drawn_to.0.name', 'الإبداع والابتكار')
        // The approved grade and facilitator note keep displaying normally.
        ->assertJsonPath('data.submission.grade_awarded', 10)
        ->assertJsonPath('data.submission.teacher_note_ar', 'عمل ممتاز');
});

test('a modern submission carries no legacy marker through the endpoints', function () {
    StepSubmission::create([
        'step_id' => $this->compassStep->id,
        'student_id' => $this->student->id,
        'status' => 'submitted',
        'content_json' => [
            '_type' => 'compass',
            'top_performing_categories' => [['id' => $this->digital->id, 'name' => 'المهارات الرقمية']],
            'skills_drawn_to' => [['id' => $this->skillA->id, 'name' => 'الإبداع والابتكار']],
            'skills_actually_applied' => [['id' => $this->skillA->id, 'name' => 'الإبداع والابتكار']],
            'skills_with_impact' => [['id' => $this->skillB->id, 'name' => 'التعلم الرقمي']],
            'chosen_category_id' => $this->digital->id,
            'chosen_category_name' => 'المهارات الرقمية',
            'chosen_path' => null,
            'chosen_role' => null,
            'top_category_id' => $this->digital->id,
        ],
    ]);

    $this->actingAs($this->student, 'sanctum');

    $this->getJson("/api/v1/student/journey/steps/{$this->compassStep->id}")
        ->assertOk()
        ->assertJsonMissingPath('data.submission.content_json._legacy');
});

// ─── The stored row must never change ─────────────────────────────────────────

test('reading through every adapted endpoint leaves the stored content_json untouched', function () {
    $sub = legacyCompassSubmission($this);

    // Re-read from the database so the "before" snapshot is MySQL's own
    // normalised JSON, not Laravel's in-memory encoding — otherwise this
    // compares two different serialisations of identical data.
    $stored = StepSubmission::find($sub->id)->getRawOriginal('content_json');

    $this->actingAs($this->student, 'sanctum');
    $this->getJson("/api/v1/student/journey/steps/{$this->compassStep->id}")->assertOk();
    $this->getJson("/api/v1/student/journey/steps/{$this->compassStep->id}/submission")->assertOk();

    $this->actingAs($this->teacher, 'sanctum');
    $this->getJson("/api/v1/teacher/journey/submissions/{$sub->id}")->assertOk();

    $fresh = StepSubmission::find($sub->id);

    // Byte-for-byte: the adapter is a read model and must never be persisted.
    expect($fresh->getRawOriginal('content_json'))->toBe($stored);
    expect($fresh->content_json)->not->toHaveKey('_legacy');
    expect($fresh->content_json)->toHaveKey('skills');
});
