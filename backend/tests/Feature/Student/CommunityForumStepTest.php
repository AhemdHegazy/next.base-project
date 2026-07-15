<?php

use App\Models\Activity;
use App\Models\Category;
use App\Models\Journey;
use App\Models\JourneyPhase;
use App\Models\JourneyStation;
use App\Models\StepSubmission;
use App\Models\TeacherStudent;
use App\Models\User;
use Database\Seeders\AssessmentCategoriesSeeder;
use Database\Seeders\AssessmentSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->seed(AssessmentSeeder::class);
    $this->seed(AssessmentCategoriesSeeder::class);

    $this->categories = Category::orderBy('order')->get();

    $journey = Journey::create([
        'title_ar'  => 'رحلة المؤثر المهاري',
        'title_en'  => 'Journey',
        'is_active' => true,
    ]);
    $phase = JourneyPhase::create([
        'journey_id' => $journey->id,
        'title_ar'   => 'المرحلة الثانية',
        'title_en'   => 'Phase 2',
        'order'      => 1,
    ]);
    $station = JourneyStation::create([
        'phase_id' => $phase->id,
        'title_ar' => 'محطة',
        'title_en' => 'Station',
        'order'    => 1,
    ]);

    $this->step = Activity::create([
        'journey_id'  => $journey->id,
        'phase_id'    => $phase->id,
        'station_id'  => $station->id,
        'title_ar'    => 'مجتمعات التطبيق المهاري',
        'title_en'    => 'Community forum',
        'type'        => 'community_forum',
        'is_active'   => true,
        'is_primary'  => false,
        'grade_upper' => 60,
        'grade_lower' => 30,
        'order'       => 1,
    ]);

    $this->teacher = User::factory()->teacher()->create();
    $this->student = User::factory()->student()->create();
    TeacherStudent::create(['teacher_id' => $this->teacher->id, 'student_id' => $this->student->id]);
});

/** A complete worksheet: expectations + every domain × the three prompts. */
function communityForumPayload($categories): array
{
    return [
        'community_expectations' => 'أتوقع أن أتعلم من زملائي وأن أشارك خبرتي.',
        'categories'             => $categories->map(fn ($c) => [
            'category_id'                      => $c->id,
            'name_ar'                          => $c->name_ar,
            'description'                      => "وصف {$c->name_ar}",
            'uses_in_practical_and_daily_life' => "استخدامات {$c->name_ar}",
            'impact_on_individual_society'     => "تأثير {$c->name_ar}",
        ])->all(),
    ];
}

// ─── Student: show ────────────────────────────────────────────────────────────

test('the step payload carries the four skill domains', function () {
    $this->actingAs($this->student, 'sanctum');

    $this->getJson("/api/v1/student/journey/steps/{$this->step->id}")
        ->assertOk()
        ->assertJsonCount(4, 'data.categories')
        ->assertJsonPath('data.categories.0.name_ar', 'المهارات الذهنية');
});

// ─── Student: submit ──────────────────────────────────────────────────────────

test('a student can submit the worksheet', function () {
    $this->actingAs($this->student, 'sanctum');

    $this->postJson("/api/v1/student/journey/steps/{$this->step->id}/submit", communityForumPayload($this->categories))
        ->assertOk()
        ->assertJsonPath('data.status', 'submitted');

    $submission = StepSubmission::where('step_id', $this->step->id)->first();

    expect($submission->content_json['_type'])->toBe('community_forum')
        ->and($submission->content_json['community_expectations'])->toBe('أتوقع أن أتعلم من زملائي وأن أشارك خبرتي.')
        ->and($submission->content_json['categories'])->toHaveCount(4);
});

test('the stored name_ar comes from the database, not the client', function () {
    $this->actingAs($this->student, 'sanctum');

    $payload = communityForumPayload($this->categories);
    // A client sending a wrong label must not be able to poison the stored row.
    $payload['categories'][0]['name_ar'] = 'اسم مزيف';

    $this->postJson("/api/v1/student/journey/steps/{$this->step->id}/submit", $payload)->assertOk();

    $stored = StepSubmission::where('step_id', $this->step->id)->first()->content_json;

    expect($stored['categories'][0]['name_ar'])->toBe($this->categories[0]->name_ar);
});

test('submitting with a missing field fails validation', function () {
    $this->actingAs($this->student, 'sanctum');

    $payload = communityForumPayload($this->categories);
    $payload['categories'][2]['impact_on_individual_society'] = '';

    $this->postJson("/api/v1/student/journey/steps/{$this->step->id}/submit", $payload)
        ->assertUnprocessable();
});

test('submitting without expectations fails validation', function () {
    $this->actingAs($this->student, 'sanctum');

    $payload = communityForumPayload($this->categories);
    unset($payload['community_expectations']);

    $this->postJson("/api/v1/student/journey/steps/{$this->step->id}/submit", $payload)
        ->assertUnprocessable();
});

test('submitting with a non-existent category fails validation', function () {
    $this->actingAs($this->student, 'sanctum');

    $payload = communityForumPayload($this->categories);
    $payload['categories'][0]['category_id'] = 99999;

    $this->postJson("/api/v1/student/journey/steps/{$this->step->id}/submit", $payload)
        ->assertUnprocessable();
});

// ─── Student: draft ───────────────────────────────────────────────────────────

test('a draft accepts a partially filled sheet', function () {
    $this->actingAs($this->student, 'sanctum');

    $this->postJson("/api/v1/student/journey/steps/{$this->step->id}/save", [
        'community_expectations' => 'مسودة',
        'categories'             => [[
            'category_id' => $this->categories[0]->id,
            'description' => 'وصف جزئي',
        ]],
    ])->assertOk();

    $submission = StepSubmission::where('step_id', $this->step->id)->first();

    expect($submission->status)->toBe('in_progress')
        ->and($submission->content_json['community_expectations'])->toBe('مسودة')
        // The untouched prompts normalize to '' rather than vanishing.
        ->and($submission->content_json['categories'][0]['impact_on_individual_society'])->toBe('');
});

// ─── Facilitator: grading ─────────────────────────────────────────────────────

test('the facilitator awards the lower grade with tier=lower', function () {
    $this->actingAs($this->student, 'sanctum');
    $this->postJson("/api/v1/student/journey/steps/{$this->step->id}/submit", communityForumPayload($this->categories))->assertOk();

    $submission = StepSubmission::where('step_id', $this->step->id)->first();

    $this->actingAs($this->teacher, 'sanctum');
    $this->postJson("/api/v1/teacher/journey/submissions/{$submission->id}/approve", [
        'tier'    => 'lower',
        'note_ar' => 'عمل جيد، طوّر التفاصيل.',
    ])->assertOk();

    $submission->refresh();

    expect($submission->status)->toBe('approved')
        ->and((int) $submission->grade_awarded)->toBe(30)
        ->and($submission->teacher_note_ar)->toBe('عمل جيد، طوّر التفاصيل.');
});

test('the facilitator awards the upper grade with tier=upper', function () {
    $this->actingAs($this->student, 'sanctum');
    $this->postJson("/api/v1/student/journey/steps/{$this->step->id}/submit", communityForumPayload($this->categories))->assertOk();

    $submission = StepSubmission::where('step_id', $this->step->id)->first();

    $this->actingAs($this->teacher, 'sanctum');
    $this->postJson("/api/v1/teacher/journey/submissions/{$submission->id}/approve", [
        'tier'    => 'upper',
        'note_ar' => 'مؤثر',
    ])->assertOk();

    expect((int) $submission->refresh()->grade_awarded)->toBe(60);
});

test('a teacher who does not own the student cannot approve', function () {
    $this->actingAs($this->student, 'sanctum');
    $this->postJson("/api/v1/student/journey/steps/{$this->step->id}/submit", communityForumPayload($this->categories))->assertOk();

    $submission = StepSubmission::where('step_id', $this->step->id)->first();

    $other = User::factory()->teacher()->create();
    $this->actingAs($other, 'sanctum');

    $this->postJson("/api/v1/teacher/journey/submissions/{$submission->id}/approve", [
        'tier' => 'upper',
    ])->assertForbidden();
});
