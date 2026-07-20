<?php

use App\Domain\Journey\ActivityConfig;
use App\Models\Activity;
use App\Models\Journey;
use App\Models\JourneyPhase;
use App\Models\JourneyStation;
use App\Models\StepSubmission;
use App\Models\TeacherStudent;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

const WAVE_B_REFLECTION_TYPES = ['reflection', 'reflection_ambassador', 'reflection_space'];

beforeEach(function () {
    $this->journey = Journey::create([
        'title_ar' => 'رحلة المؤثر المهاري',
        'title_en' => 'Journey',
        'is_active' => true,
    ]);
    $this->phase = JourneyPhase::create([
        'journey_id' => $this->journey->id,
        'title_ar' => 'مرحلة',
        'title_en' => 'Phase',
        'order' => 1,
    ]);
    $this->station = JourneyStation::create([
        'phase_id' => $this->phase->id,
        'title_ar' => 'محطة',
        'title_en' => 'Station',
        'order' => 1,
    ]);

    $this->teacher = User::factory()->teacher()->create();
    $this->student = User::factory()->student()->create();
    TeacherStudent::create(['teacher_id' => $this->teacher->id, 'student_id' => $this->student->id]);
});

function reflectionStep($test, string $type = 'reflection', array $config = [], int $order = 1): Activity
{
    return Activity::create([
        'journey_id' => $test->journey->id,
        'phase_id' => $test->phase->id,
        'station_id' => $test->station->id,
        'title_ar' => 'تأمل '.$type,
        'title_en' => $type,
        'type' => $type,
        'config_json' => $config,
        'is_active' => true,
        'is_primary' => false,
        'grade_upper' => 10,
        'grade_lower' => 5,
        'order' => $order,
    ]);
}

function reflectionPayload(string $text = 'نص تأملي كاف للإرسال'): array
{
    return ['text' => $text];
}

test('ActivityConfig normalises the three Wave B reflection types', function () {
    expect(ActivityConfig::normalize('reflection', ['prompt_ar' => 'سؤال', 'prompt_en' => 'Question']))
        ->toBe(['subtype' => 'reflection', 'prompt_ar' => 'سؤال', 'prompt_en' => 'Question'])
        ->and(ActivityConfig::normalize('reflection_ambassador', null))
        ->toBe(['subtype' => 'ambassador', 'prompt_ar' => '', 'prompt_en' => ''])
        ->and(ActivityConfig::normalize('reflection_space', ['subtype' => 'custom']))
        ->toBe(['subtype' => 'custom', 'prompt_ar' => '', 'prompt_en' => '']);
});

test('show returns the unified activity contract for every reflection type', function () {
    $this->actingAs($this->student, 'sanctum');

    foreach (WAVE_B_REFLECTION_TYPES as $i => $type) {
        $step = reflectionStep($this, $type, ['prompt_ar' => 'موجه '.$type], $i + 1);

        $this->getJson("/api/v1/student/journey/steps/{$step->id}")
            ->assertOk()
            ->assertJsonPath('data.activity.type', $type)
            ->assertJsonPath('data.activity.config.prompt_ar', 'موجه '.$type)
            ->assertJsonPath('data.activity.grade.upper', 10)
            ->assertJsonStructure(['data' => ['step' => ['config_json'], 'activity', 'submission']]);
    }
});

test('a draft accepts partial reflection content and preserves the stored shape', function () {
    $step = reflectionStep($this, 'reflection');
    $this->actingAs($this->student, 'sanctum');

    $this->postJson("/api/v1/student/journey/steps/{$step->id}/save", ['text' => 'مسودة'])
        ->assertOk()
        ->assertJsonPath('data.status', 'in_progress');

    $submission = StepSubmission::where('step_id', $step->id)->first();

    expect($submission->content_json)->toBe(['text' => 'مسودة', '_type' => 'reflection']);
});

test('a draft may be empty but invalid text types are rejected', function () {
    $step = reflectionStep($this, 'reflection_space');
    $this->actingAs($this->student, 'sanctum');

    $this->postJson("/api/v1/student/journey/steps/{$step->id}/save", [])
        ->assertOk();

    expect(StepSubmission::where('step_id', $step->id)->first()->content_json)
        ->toBe(['_type' => 'reflection_space']);

    $this->postJson("/api/v1/student/journey/steps/{$step->id}/save", ['text' => ['bad']])
        ->assertUnprocessable();
});

test('submit is strict and preserves content_json for all three type names', function () {
    $this->actingAs($this->student, 'sanctum');

    foreach (WAVE_B_REFLECTION_TYPES as $type) {
        $step = reflectionStep($this, $type);

        $this->postJson("/api/v1/student/journey/steps/{$step->id}/submit", reflectionPayload('تأمل كامل صالح للحفظ'))
            ->assertOk()
            ->assertJsonPath('data.status', 'submitted');

        expect(StepSubmission::where('step_id', $step->id)->first()->content_json)
            ->toBe(['text' => 'تأمل كامل صالح للحفظ', '_type' => $type]);
    }
});

test('too-short reflection submit fails validation', function () {
    $step = reflectionStep($this, 'reflection_ambassador');
    $this->actingAs($this->student, 'sanctum');

    $this->postJson("/api/v1/student/journey/steps/{$step->id}/submit", ['text' => 'قصير'])
        ->assertUnprocessable();

    expect(StepSubmission::where('step_id', $step->id)->exists())->toBeFalse();
});

test('submitted and approved reflection rows reject draft edits', function () {
    $submitted = reflectionStep($this, 'reflection', [], 1);
    $approved = reflectionStep($this, 'reflection_space', [], 2);

    StepSubmission::create([
        'step_id' => $submitted->id,
        'student_id' => $this->student->id,
        'status' => 'submitted',
        'content_json' => ['text' => 'الأصل', '_type' => 'reflection'],
    ]);
    StepSubmission::create([
        'step_id' => $approved->id,
        'student_id' => $this->student->id,
        'status' => 'approved',
        'content_json' => ['text' => 'الأصل', '_type' => 'reflection_space'],
        'grade_awarded' => 10,
        'approved_at' => now(),
    ]);

    $this->actingAs($this->student, 'sanctum');

    $this->postJson("/api/v1/student/journey/steps/{$submitted->id}/save", ['text' => 'تعديل'])
        ->assertStatus(422);
    $this->postJson("/api/v1/student/journey/steps/{$approved->id}/save", ['text' => 'تعديل'])
        ->assertStatus(422);

    expect(StepSubmission::where('step_id', $submitted->id)->first()->content_json['text'])->toBe('الأصل')
        ->and(StepSubmission::where('step_id', $approved->id)->first()->content_json['text'])->toBe('الأصل');
});

test('locked reflection access is reported by the activity contract', function () {
    $first = reflectionStep($this, 'reflection', [], 1);
    $locked = reflectionStep($this, 'reflection_ambassador', [], 2);

    $this->actingAs($this->student, 'sanctum');

    $this->getJson("/api/v1/student/journey/steps/{$first->id}")
        ->assertOk()
        ->assertJsonPath('data.activity.locked', false);

    $this->getJson("/api/v1/student/journey/steps/{$locked->id}")
        ->assertOk()
        ->assertJsonPath('data.activity.locked', true);
});

test('passive GET creates only the normal empty submission row and does not mutate content', function () {
    $step = reflectionStep($this, 'reflection_space');
    $this->actingAs($this->student, 'sanctum');

    $this->getJson("/api/v1/student/journey/steps/{$step->id}")->assertOk();
    $this->getJson("/api/v1/student/journey/steps/{$step->id}")->assertOk();

    $submissions = StepSubmission::where('step_id', $step->id)
        ->where('student_id', $this->student->id)
        ->get();

    expect($submissions)->toHaveCount(1)
        ->and($submissions->first()->status)->toBe('not_started')
        ->and($submissions->first()->content_json)->toBeNull();
});
