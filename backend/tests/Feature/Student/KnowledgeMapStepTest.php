<?php

use App\Models\Activity;
use App\Models\Category;
use App\Models\RelatedValueSkill;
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

beforeEach(function () {
    $this->seed(AssessmentSeeder::class);
    $this->seed(AssessmentCategoriesSeeder::class);

    $this->category = Category::where('name_ar', 'المهارات الذهنية')->first();

    // No SkillFactory — the model auto-generates `slug` from `name_en`.
    // category_id matters: related values are scoped to the skill's own domain.
    $this->skill = Skill::create([
        'name_ar'     => 'الإبداع والابتكار',
        'name_en'     => 'Creativity',
        'category_id' => $this->category->id,
    ]);

    // Skill-specific value (ordered ahead of the general ones in the payload).
    $this->relatedValue = RelatedValueSkill::factory()->create([
        'category_id' => $this->category->id,
        'skill_id'    => $this->skill->id,
        'title'       => 'مبتكر حلول',
        'type'        => 'role',
        'order'       => 1,
    ]);

    // General value (skill_id null) — offered for every skill.
    $this->generalValue = RelatedValueSkill::factory()->create([
        'category_id' => $this->category->id,
        'skill_id'    => null,
        'title'       => 'قيمة عامة',
        'type'        => 'value',
        'order'       => 2,
    ]);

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
        'title_ar'    => 'خرائط المعرفة',
        'title_en'    => 'Knowledge map',
        'type'        => 'knowledge_map',
        'is_active'   => true,
        'is_primary'  => false,
        'grade_upper' => 80,
        'grade_lower' => 40,
        'order'       => 1,
    ]);

    $this->teacher = User::factory()->teacher()->create();
    $this->student = User::factory()->student()->create();
    TeacherStudent::create(['teacher_id' => $this->teacher->id, 'student_id' => $this->student->id]);
});

function knowledgeMapPayload($skill, $relatedValue): array
{
    return [
        'expectations'               => 'أتوقع أن أفهم مهاراتي بعمق.',
        'skill_id'                   => $skill->id,
        'definition_and_goal'        => 'توليد أفكار جديدة وتطبيقها.',
        'related_value_id'           => $relatedValue->id,
        'governing_principles'       => 'أستخدمها عند مواجهة مشكلة.',
        'mature_behaviors'           => 'تظهر حين أقترح حلاً مختلفاً.',
        'applied_contexts'           => ['اجتماعية', 'تعليمية'],
        'improvement_after_applying' => 'سأصبح أسرع في حل المشكلات.',
    ];
}

// ─── Student: show ────────────────────────────────────────────────────────────

test('the step payload carries skills and related-value skills with their skill link', function () {
    $this->actingAs($this->student, 'sanctum');

    $res = $this->getJson("/api/v1/student/journey/steps/{$this->step->id}")
        ->assertOk()
        ->assertJsonPath('data.skills.0.name_ar', 'الإبداع والابتكار')
        // Skill-specific values are ordered ahead of the general ones, and the
        // skill_id + category name ride along so the worksheet can filter/group.
        ->assertJsonPath('data.related_values.0.name', 'مبتكر حلول')
        ->assertJsonPath('data.related_values.0.skill_id', $this->skill->id)
        ->assertJsonPath('data.related_values.0.category_name', 'المهارات الذهنية');

    $values = collect($res->json('data.related_values'));
    expect($values)->toHaveCount(2)
        ->and($values->firstWhere('name', 'قيمة عامة')['skill_id'])->toBeNull();
});

// ─── Student: submit ──────────────────────────────────────────────────────────

test('a student can submit the knowledge map', function () {
    $this->actingAs($this->student, 'sanctum');

    $this->postJson("/api/v1/student/journey/steps/{$this->step->id}/submit", knowledgeMapPayload($this->skill, $this->relatedValue))
        ->assertOk()
        ->assertJsonPath('data.status', 'submitted');

    $content = StepSubmission::where('step_id', $this->step->id)->first()->content_json;

    expect($content['_type'])->toBe('knowledge_map')
        // Both labels are resolved server-side from the ids.
        ->and($content['skill_name'])->toBe('الإبداع والابتكار')
        ->and($content['related_value'])->toBe('مبتكر حلول')
        ->and($content['applied_contexts'])->toBe(['اجتماعية', 'تعليمية']);
});

test('the related value is optional', function () {
    $this->actingAs($this->student, 'sanctum');

    $payload = knowledgeMapPayload($this->skill, $this->relatedValue);
    $payload['related_value_id'] = null;

    $this->postJson("/api/v1/student/journey/steps/{$this->step->id}/submit", $payload)->assertOk();

    $content = StepSubmission::where('step_id', $this->step->id)->first()->content_json;

    expect($content['related_value_id'])->toBeNull()
        ->and($content['related_value'])->toBeNull();
});

test('submitting without a skill fails validation', function () {
    $this->actingAs($this->student, 'sanctum');

    $payload = knowledgeMapPayload($this->skill, $this->relatedValue);
    unset($payload['skill_id']);

    $this->postJson("/api/v1/student/journey/steps/{$this->step->id}/submit", $payload)
        ->assertUnprocessable();
});

test('submitting with an out-of-list applied context fails validation', function () {
    $this->actingAs($this->student, 'sanctum');

    $payload = knowledgeMapPayload($this->skill, $this->relatedValue);
    $payload['applied_contexts'] = ['رياضية'];

    $this->postJson("/api/v1/student/journey/steps/{$this->step->id}/submit", $payload)
        ->assertUnprocessable();
});

test('submitting with no applied context fails validation', function () {
    $this->actingAs($this->student, 'sanctum');

    $payload = knowledgeMapPayload($this->skill, $this->relatedValue);
    $payload['applied_contexts'] = [];

    $this->postJson("/api/v1/student/journey/steps/{$this->step->id}/submit", $payload)
        ->assertUnprocessable();
});

test('submitting with a non-existent related value fails validation', function () {
    $this->actingAs($this->student, 'sanctum');

    $payload = knowledgeMapPayload($this->skill, $this->relatedValue);
    $payload['related_value_id'] = 99999;

    $this->postJson("/api/v1/student/journey/steps/{$this->step->id}/submit", $payload)
        ->assertUnprocessable();
});

// ─── Domain scoping ───────────────────────────────────────────────────────────
//
// A related value belongs to a skill domain and optionally to one skill. The
// worksheet offers the chosen skill's values plus the domain-wide ones from
// that same domain — `exists:` alone would let a crafted request store any row.

test('a domain-wide value from the same domain is accepted', function () {
    $this->actingAs($this->student, 'sanctum');

    $payload = knowledgeMapPayload($this->skill, $this->generalValue);

    $this->postJson("/api/v1/student/journey/steps/{$this->step->id}/submit", $payload)->assertOk();

    expect(StepSubmission::where('step_id', $this->step->id)->first()->content_json['related_value'])
        ->toBe('قيمة عامة');
});

test('a domain-wide value from another domain is rejected', function () {
    $otherDomain = Category::where('name_ar', 'المهارات الرقمية')->first();
    $foreignValue = RelatedValueSkill::factory()->create([
        'category_id' => $otherDomain->id,
        'skill_id'    => null,
        'title'       => 'قيمة مجال آخر',
        'type'        => 'value',
    ]);

    $this->actingAs($this->student, 'sanctum');

    $this->postJson(
        "/api/v1/student/journey/steps/{$this->step->id}/submit",
        knowledgeMapPayload($this->skill, $foreignValue),
    )->assertUnprocessable()->assertJsonValidationErrors('related_value_id');
});

test('a value bound to a different skill in the same domain is rejected', function () {
    $sibling = Skill::create([
        'name_ar'     => 'التحليل النقدي',
        'name_en'     => 'Critical Thinking',
        'category_id' => $this->category->id,
    ]);
    $siblingValue = RelatedValueSkill::factory()->create([
        'category_id' => $this->category->id,
        'skill_id'    => $sibling->id,
        'title'       => 'قيمة مهارة أخرى',
        'type'        => 'value',
    ]);

    $this->actingAs($this->student, 'sanctum');

    $this->postJson(
        "/api/v1/student/journey/steps/{$this->step->id}/submit",
        knowledgeMapPayload($this->skill, $siblingValue),
    )->assertUnprocessable()->assertJsonValidationErrors('related_value_id');
});

test('a value filed under a domain its own skill does not belong to is rejected', function () {
    // The shape of the one bad row in production: points at a domain-1 skill
    // while filed under another domain, so it is offered by neither.
    $otherDomain = Category::where('name_ar', 'المهارات الرقمية')->first();
    $misfiled = RelatedValueSkill::factory()->create([
        'category_id' => $otherDomain->id,
        'skill_id'    => $this->skill->id,
        'title'       => 'قيمة مصنّفة خطأ',
        'type'        => 'value',
    ]);

    $this->actingAs($this->student, 'sanctum');

    $this->postJson(
        "/api/v1/student/journey/steps/{$this->step->id}/submit",
        knowledgeMapPayload($this->skill, $misfiled),
    )->assertUnprocessable()->assertJsonValidationErrors('related_value_id');
});

// ─── Student: draft ───────────────────────────────────────────────────────────

test('a draft accepts a partially filled map', function () {
    $this->actingAs($this->student, 'sanctum');

    $this->postJson("/api/v1/student/journey/steps/{$this->step->id}/save", [
        'expectations' => 'مسودة',
        'skill_id'     => $this->skill->id,
    ])->assertOk();

    $submission = StepSubmission::where('step_id', $this->step->id)->first();

    expect($submission->status)->toBe('in_progress')
        ->and($submission->content_json['skill_name'])->toBe('الإبداع والابتكار')
        ->and($submission->content_json['applied_contexts'])->toBe([]);
});

// ─── Facilitator: grading ─────────────────────────────────────────────────────

test('the facilitator awards the lower grade with tier=lower', function () {
    $this->actingAs($this->student, 'sanctum');
    $this->postJson("/api/v1/student/journey/steps/{$this->step->id}/submit", knowledgeMapPayload($this->skill, $this->relatedValue))->assertOk();

    $submission = StepSubmission::where('step_id', $this->step->id)->first();

    $this->actingAs($this->teacher, 'sanctum');
    $this->postJson("/api/v1/teacher/journey/submissions/{$submission->id}/approve", [
        'tier'    => 'lower',
        'note_ar' => 'خريطة جيدة.',
    ])->assertOk();

    $submission->refresh();

    expect($submission->status)->toBe('approved')
        ->and((int) $submission->grade_awarded)->toBe(40)
        ->and($submission->teacher_note_ar)->toBe('خريطة جيدة.');
});

test('the facilitator awards the upper grade with tier=upper', function () {
    $this->actingAs($this->student, 'sanctum');
    $this->postJson("/api/v1/student/journey/steps/{$this->step->id}/submit", knowledgeMapPayload($this->skill, $this->relatedValue))->assertOk();

    $submission = StepSubmission::where('step_id', $this->step->id)->first();

    $this->actingAs($this->teacher, 'sanctum');
    $this->postJson("/api/v1/teacher/journey/submissions/{$submission->id}/approve", ['tier' => 'upper'])->assertOk();

    expect((int) $submission->refresh()->grade_awarded)->toBe(80);
});

test('a teacher who does not own the student cannot approve', function () {
    $this->actingAs($this->student, 'sanctum');
    $this->postJson("/api/v1/student/journey/steps/{$this->step->id}/submit", knowledgeMapPayload($this->skill, $this->relatedValue))->assertOk();

    $submission = StepSubmission::where('step_id', $this->step->id)->first();

    $other = User::factory()->teacher()->create();
    $this->actingAs($other, 'sanctum');

    $this->postJson("/api/v1/teacher/journey/submissions/{$submission->id}/approve", ['tier' => 'upper'])
        ->assertForbidden();
});
