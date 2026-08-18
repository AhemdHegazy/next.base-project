<?php

use App\Jobs\CheckPassportEligibility;
use App\Models\Activity;
use App\Models\AssessmentAttempt;
use App\Models\AttemptCategoryScore;
use App\Models\AttemptSkillScore;
use App\Models\CareerPath;
use App\Models\Category;
use App\Models\Journey;
use App\Models\JourneyPhase;
use App\Models\JourneyStation;
use App\Models\Level;
use App\Models\PassportRecord;
use App\Models\Skill;
use App\Models\StepSubmission;
use App\Models\TeacherStudent;
use App\Models\User;
use Database\Seeders\AssessmentCategoriesSeeder;
use Database\Seeders\AssessmentSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

/**
 * An active journey with: a graded compass step and a graded reflection step under
 * a station (both actionable), plus an external phase holding one never-approved
 * step — which must never block the passport.
 */
beforeEach(function () {
    $this->seed(AssessmentSeeder::class);
    $this->seed(AssessmentCategoriesSeeder::class);

    $this->mental = Category::where('name_ar', 'المهارات الذهنية')->first();
    $this->digital = Category::where('name_ar', 'المهارات الرقمية')->first();

    $this->skillA = Skill::create(['name_ar' => 'الإبداع والابتكار', 'name_en' => 'Creativity']);
    $this->skillB = Skill::create(['name_ar' => 'التعلم الرقمي', 'name_en' => 'Digital learning']);

    $this->path = CareerPath::factory()->create([
        'category_id' => $this->digital->id, 'name' => 'مطور تطبيقات', 'type' => 'path',
    ]);
    $this->role = CareerPath::factory()->create([
        'category_id' => $this->digital->id, 'name' => 'مبتكر رقمي', 'type' => 'role',
    ]);

    $this->journey = Journey::create([
        'title_ar'           => 'رحلة المؤثر المهاري',
        'title_en'           => 'Journey',
        'is_active'          => true,
        'passport_threshold' => 50,
        'badge_threshold'    => 90,
    ]);

    $phase = JourneyPhase::create([
        'journey_id' => $this->journey->id, 'title_ar' => 'المرحلة الثانية',
        'title_en' => 'Phase 2', 'order' => 1,
    ]);
    $station = JourneyStation::create([
        'phase_id' => $phase->id, 'title_ar' => 'محطة', 'title_en' => 'Station', 'order' => 1,
    ]);

    $this->compassStep = Activity::create([
        'journey_id' => $this->journey->id, 'phase_id' => $phase->id, 'station_id' => $station->id,
        'title_ar' => 'البوصلة المهارية', 'title_en' => 'Compass', 'type' => 'compass',
        'is_active' => true, 'is_primary' => false,
        'grade_upper' => 60, 'grade_lower' => 30, 'order' => 1,
    ]);

    $this->otherStep = Activity::create([
        'journey_id' => $this->journey->id, 'phase_id' => $phase->id, 'station_id' => $station->id,
        'title_ar' => 'تأمل', 'title_en' => 'Reflection', 'type' => 'reflection',
        'is_active' => true, 'is_primary' => false,
        'grade_upper' => 40, 'grade_lower' => 20, 'order' => 2,
    ]);

    // An external phase whose step is never approved — must not gate the passport.
    $externalPhase = JourneyPhase::create([
        'journey_id' => $this->journey->id, 'title_ar' => 'مرحلة خارجية',
        'title_en' => 'External', 'order' => 2, 'is_external' => true,
    ]);
    $this->externalStep = Activity::create([
        'journey_id' => $this->journey->id, 'phase_id' => $externalPhase->id, 'station_id' => null,
        'title_ar' => 'نشاط خارجي', 'title_en' => 'External step', 'type' => 'reflection',
        'is_active' => true, 'order' => 1,
    ]);

    $this->teacher = User::factory()->teacher()->create();
    $this->student = User::factory()->student()->create();
    TeacherStudent::create(['teacher_id' => $this->teacher->id, 'student_id' => $this->student->id]);
});

function compassPayload($category, $skillA, $skillB, $path, $role): array
{
    return [
        'top_performing_categories' => [$category->id],
        'skills_drawn_to'           => [$skillA->id],
        'skills_actually_applied'   => [$skillA->id, $skillB->id],
        'skills_with_impact'        => [$skillB->id],
        'chosen_category_id'        => $category->id,
        'chosen_path_id'            => $path->id,
        'chosen_role_id'            => $role->id,
    ];
}

/** Approves a step for the student at its upper grade, as the facilitator would. */
function approveStep($test, Activity $step, int $grade): StepSubmission
{
    $sub = StepSubmission::firstOrCreate(
        ['step_id' => $step->id, 'student_id' => $test->student->id],
        ['status' => 'not_started'],
    );
    $sub->update(['status' => 'approved', 'grade_awarded' => $grade, 'approved_at' => now()]);

    return $sub;
}

// ─── Student: show ────────────────────────────────────────────────────────────

test('the compass payload carries skills and career paths', function () {
    $this->actingAs($this->student, 'sanctum');

    $this->getJson("/api/v1/student/journey/steps/{$this->compassStep->id}")
        ->assertOk()
        ->assertJsonPath('data.skills.0.name_ar', 'الإبداع والابتكار')
        ->assertJsonCount(2, 'data.career_paths');
});

/**
 * A pre-assessment step plus a completed attempt is the only path that reaches
 * loadTopSkills() — without one it returns [] early and never selects from
 * `skills`, which is how a select of the non-existent `skills.category_id`
 * column reached production and 500'd the compass step for any student who had
 * actually finished the pre-assessment.
 */
test('the compass payload carries the top skills of a completed pre-assessment', function () {
    Activity::create([
        'journey_id'  => $this->journey->id,
        'phase_id'    => $this->compassStep->phase_id,
        'station_id'  => $this->compassStep->station_id,
        'title_ar'    => 'القياس القبلي', 'title_en' => 'Pre-assessment',
        'type'        => 'assessment_pre',
        'is_active'   => true, 'order' => 0,
        'config_json' => ['assessment_id' => 1],
    ]);

    $attempt = AssessmentAttempt::create([
        'student_id'    => $this->student->id,
        'assessment_id' => 1,
        'started_at'    => now(),
        'completed_at'  => now(),
        'status'        => 'completed',
    ]);

    AttemptSkillScore::create([
        'attempt_id' => $attempt->id, 'skill_id' => $this->skillA->id,
        'total_points' => 10, 'earned_points' => 8, 'score_percentage' => 80,
    ]);
    AttemptSkillScore::create([
        'attempt_id' => $attempt->id, 'skill_id' => $this->skillB->id,
        'total_points' => 10, 'earned_points' => 4, 'score_percentage' => 40,
    ]);

    $this->actingAs($this->student, 'sanctum');

    $this->getJson("/api/v1/student/journey/steps/{$this->compassStep->id}")
        ->assertOk()
        ->assertJsonCount(2, 'data.top_skills')
        ->assertJsonPath('data.top_skills.0.skill_name_ar', 'الإبداع والابتكار')
        ->assertJsonPath('data.top_skills.0.current_level_label', 'مؤثر')
        ->assertJsonPath('data.top_skills.1.current_level_label', 'مبتدئ');
});

test('compass categories resolve scores from assessment_pre steps', function () {
    Activity::create([
        'journey_id'  => $this->journey->id,
        'phase_id'    => $this->compassStep->phase_id,
        'station_id'  => $this->compassStep->station_id,
        'title_ar'    => 'القياس القبلي', 'title_en' => 'Pre-assessment',
        'type'        => 'assessment_pre',
        'is_active'   => true, 'order' => 0,
        'config_json' => ['assessment_id' => 1, 'assessment_type' => 'pre'],
    ]);

    $level = Level::create([
        'name_ar' => 'متوسط', 'name_en' => 'Mid', 'color' => '#86A15A',
        'min_score' => 0, 'max_score' => 100, 'order' => 1,
        'type' => 'category', 'category_id' => $this->digital->id,
    ]);

    $attempt = AssessmentAttempt::create([
        'student_id'    => $this->student->id,
        'assessment_id' => 1,
        'started_at'    => now(),
        'completed_at'  => now(),
        'status'        => 'completed',
    ]);

    AttemptCategoryScore::create([
        'attempt_id'       => $attempt->id,
        'category_id'      => $this->digital->id,
        'total_points'     => 40,
        'earned_points'    => 28,
        'score_percentage' => 70,
        'level_id'         => $level->id,
    ]);
    AttemptCategoryScore::create([
        'attempt_id'       => $attempt->id,
        'category_id'      => $this->mental->id,
        'total_points'     => 40,
        'earned_points'    => 12,
        'score_percentage' => 30,
        'level_id'         => null,
    ]);

    $this->actingAs($this->student, 'sanctum');

    $this->getJson("/api/v1/student/journey/steps/{$this->compassStep->id}")
        ->assertOk()
        ->assertJsonPath('data.compass.top_category_id', $this->digital->id)
        ->assertJsonPath('data.compass.categories.0.category_id', $this->digital->id)
        ->assertJsonPath('data.compass.categories.0.earned_points', 28)
        ->assertJsonPath('data.compass.categories.0.level.name_ar', 'متوسط')
        ->assertJsonPath('data.compass.categories.0.level.color', '#86A15A')
        ->assertJsonPath('data.activity.config.compass.categories.0.earned_points', 28);
});

// ─── Student: submit ──────────────────────────────────────────────────────────

test('a student can submit the compass', function () {
    $this->actingAs($this->student, 'sanctum');

    $this->postJson("/api/v1/student/journey/steps/{$this->compassStep->id}/submit",
        compassPayload($this->digital, $this->skillA, $this->skillB, $this->path, $this->role))
        ->assertOk()
        ->assertJsonPath('data.status', 'submitted');

    $c = StepSubmission::where('step_id', $this->compassStep->id)->first()->content_json;

    expect($c['_type'])->toBe('compass')
        ->and($c['top_performing_categories'])->toBe([['id' => $this->digital->id, 'name' => 'المهارات الرقمية']])
        ->and($c['skills_actually_applied'])->toHaveCount(2)
        ->and($c['chosen_category_id'])->toBe($this->digital->id)
        ->and($c['chosen_category_name'])->toBe('المهارات الرقمية')
        ->and($c['chosen_path']['name'])->toBe('مطور تطبيقات')
        ->and($c['chosen_role']['name'])->toBe('مبتكر رقمي')
        // Kept equal to chosen_category_id for readers of the old schema.
        ->and($c['top_category_id'])->toBe($this->digital->id);
});

test('submitting without a chosen category fails validation', function () {
    $this->actingAs($this->student, 'sanctum');

    $payload = compassPayload($this->digital, $this->skillA, $this->skillB, $this->path, $this->role);
    unset($payload['chosen_category_id']);

    $this->postJson("/api/v1/student/journey/steps/{$this->compassStep->id}/submit", $payload)
        ->assertUnprocessable();
});

test('submitting with an empty part A field fails validation', function () {
    $this->actingAs($this->student, 'sanctum');

    $payload = compassPayload($this->digital, $this->skillA, $this->skillB, $this->path, $this->role);
    $payload['skills_with_impact'] = [];

    $this->postJson("/api/v1/student/journey/steps/{$this->compassStep->id}/submit", $payload)
        ->assertUnprocessable();
});

test('a draft accepts a partial compass', function () {
    $this->actingAs($this->student, 'sanctum');

    $this->postJson("/api/v1/student/journey/steps/{$this->compassStep->id}/save", [
        'skills_drawn_to' => [$this->skillA->id],
    ])->assertOk();

    $submission = StepSubmission::where('step_id', $this->compassStep->id)->first();

    expect($submission->status)->toBe('in_progress')
        ->and($submission->content_json['skills_drawn_to'])->toBe([['id' => $this->skillA->id, 'name' => 'الإبداع والابتكار']])
        ->and($submission->content_json['chosen_category_id'])->toBeNull();
});

// ─── Facilitator: grading ─────────────────────────────────────────────────────

test('the facilitator grades the compass by tier', function () {
    $this->actingAs($this->student, 'sanctum');
    $this->postJson("/api/v1/student/journey/steps/{$this->compassStep->id}/submit",
        compassPayload($this->digital, $this->skillA, $this->skillB, $this->path, $this->role))->assertOk();

    $submission = StepSubmission::where('step_id', $this->compassStep->id)->first();

    $this->actingAs($this->teacher, 'sanctum');
    $this->postJson("/api/v1/teacher/journey/submissions/{$submission->id}/approve", [
        'tier' => 'lower', 'note_ar' => 'اختيار موفق',
    ])->assertOk();

    $submission->refresh();

    expect((int) $submission->grade_awarded)->toBe(30)
        ->and($submission->teacher_note_ar)->toBe('اختيار موفق');
});

// ─── Passport: completion gate ────────────────────────────────────────────────

test('no passport while an actionable step is still unapproved', function () {
    // Points clear the threshold (60 >= 50) but the reflection step is not approved.
    $this->actingAs($this->student, 'sanctum');
    $this->postJson("/api/v1/student/journey/steps/{$this->compassStep->id}/submit",
        compassPayload($this->digital, $this->skillA, $this->skillB, $this->path, $this->role))->assertOk();
    approveStep($this, $this->compassStep, 60);

    (new CheckPassportEligibility($this->student->id))->handle();

    expect(PassportRecord::where('student_id', $this->student->id)->exists())->toBeFalse();
});

test('the passport issues once the last actionable step is approved', function () {
    $this->actingAs($this->student, 'sanctum');
    $this->postJson("/api/v1/student/journey/steps/{$this->compassStep->id}/submit",
        compassPayload($this->digital, $this->skillA, $this->skillB, $this->path, $this->role))->assertOk();
    approveStep($this, $this->compassStep, 60);
    approveStep($this, $this->otherStep, 40);

    (new CheckPassportEligibility($this->student->id))->handle();

    expect(PassportRecord::where('student_id', $this->student->id)->exists())->toBeTrue();
});

test('an unfinished external-phase step does not block the passport', function () {
    // externalStep is never approved; it sits under is_external=true so it must
    // not count towards the gate.
    $this->actingAs($this->student, 'sanctum');
    $this->postJson("/api/v1/student/journey/steps/{$this->compassStep->id}/submit",
        compassPayload($this->digital, $this->skillA, $this->skillB, $this->path, $this->role))->assertOk();
    approveStep($this, $this->compassStep, 60);
    approveStep($this, $this->otherStep, 40);

    (new CheckPassportEligibility($this->student->id))->handle();

    expect(PassportRecord::where('student_id', $this->student->id)->exists())->toBeTrue()
        ->and(StepSubmission::where('step_id', $this->externalStep->id)->where('status', 'approved')->exists())->toBeFalse();
});

// ─── Passport: category source ────────────────────────────────────────────────

test('the passport is issued on the compass-chosen category, not the measured top', function () {
    $this->actingAs($this->student, 'sanctum');
    // Chooses الرقمية in Part B even though Part A reports الذهنية as top-performing.
    $payload = compassPayload($this->digital, $this->skillA, $this->skillB, $this->path, $this->role);
    $payload['top_performing_categories'] = [$this->mental->id];

    $this->postJson("/api/v1/student/journey/steps/{$this->compassStep->id}/submit", $payload)->assertOk();
    approveStep($this, $this->compassStep, 60);
    approveStep($this, $this->otherStep, 40);

    (new CheckPassportEligibility($this->student->id))->handle();

    $record = PassportRecord::where('student_id', $this->student->id)->first();

    expect($record->category_id)->toBe($this->digital->id)
        ->and($record->fields_json['domain'])->toBe('المهارات الرقمية');
});
