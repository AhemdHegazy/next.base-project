<?php

use App\Domain\Journey\ActivityConfig;
use App\Models\Activity;
use App\Models\Journey;
use App\Models\JourneyPhase;
use App\Models\JourneyStation;
use App\Models\PassportRecord;
use App\Models\StepSubmission;
use App\Models\TeacherStudent;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

/**
 * Wave A (T11): the six display-only activity types moved onto the unified
 * ActivityRenderer contract — attendance, passport, badge, progress_report,
 * nominations_view, final_report.
 *
 * What matters on this side of the wire: `activity.config` is a stable shape per
 * type, `passport` and `badge` are told apart by config rather than by the client
 * inspecting a type or a URL, the legacy `step` key still ships untouched, and
 * looking at one of these steps changes nothing.
 */

/** The six, with the config each one must normalise to. */
const WAVE_A_CONFIG = [
    'attendance'       => ['facilitator_options_ar' => ['حضر', 'لم يحضر'], 'shows_materials' => false],
    'passport'         => ['document_kind' => 'passport'],
    'badge'            => ['document_kind' => 'badge'],
    'progress_report'  => [],
    'nominations_view' => [],
    'final_report'     => [],
];

beforeEach(function () {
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
    $this->station = JourneyStation::create([
        'phase_id' => $phase->id,
        'title_ar' => 'محطة',
        'title_en' => 'Station',
        'order'    => 1,
    ]);
    $this->journey = $journey;
    $this->phase = $phase;

    $this->teacher = User::factory()->teacher()->create();
    $this->student = User::factory()->student()->create();
    TeacherStudent::create(['teacher_id' => $this->teacher->id, 'student_id' => $this->student->id]);

    // One activity per Wave A type, in a single station, in journey order — the
    // first is therefore unlocked and the rest locked, exactly as in production.
    $this->steps = [];
    $order = 0;
    foreach (array_keys(WAVE_A_CONFIG) as $type) {
        $this->steps[$type] = Activity::create([
            'journey_id'  => $journey->id,
            'phase_id'    => $phase->id,
            'station_id'  => $this->station->id,
            'title_ar'    => 'نشاط '.$type,
            'title_en'    => $type,
            'type'        => $type,
            'is_active'   => true,
            'is_primary'  => false,
            'grade_upper' => 10,
            'grade_lower' => 5,
            'order'       => ++$order,
        ]);
    }
});

// ─── ActivityConfig::normalize ────────────────────────────────────────────────

test('every Wave A type normalises to its documented config shape', function () {
    foreach (WAVE_A_CONFIG as $type => $expected) {
        expect(ActivityConfig::normalize($type, null))->toBe($expected, $type);
        expect(ActivityConfig::normalize($type, []))->toBe($expected, $type);
    }
});

test('passport and badge are told apart by config, not by their type', function () {
    expect(ActivityConfig::normalize('passport', null)['document_kind'])->toBe('passport')
        ->and(ActivityConfig::normalize('badge', null)['document_kind'])->toBe('badge');
});

test('an admin cannot forge the document kind through config_json', function () {
    // The client decides which document to render from this key alone, so it is
    // derived from the type and never read out of admin-authored JSON.
    $forged = ['document_kind' => 'passport'];

    expect(ActivityConfig::normalize('badge', $forged)['document_kind'])->toBe('badge');
});

test('the reports normalise to an empty config whatever the raw json holds', function () {
    foreach (['progress_report', 'nominations_view', 'final_report'] as $type) {
        expect(ActivityConfig::normalize($type, ['stray' => 'value']))->toBe([], $type);
    }
});

test('attendance keeps its facilitator options and its admin overrides', function () {
    expect(ActivityConfig::normalize('attendance', ['facilitator_options_ar' => ['حاضر']]))
        ->toBe(['facilitator_options_ar' => ['حاضر'], 'shows_materials' => false]);
});

test('attendance_workshop normalises with materials flag', function () {
    expect(ActivityConfig::normalize('attendance_workshop', null))
        ->toMatchArray([
            'facilitator_options_ar' => ['حضر', 'لم يحضر'],
            'shows_materials'        => true,
        ]);
});

test('normalising leaves types outside the wave untouched', function () {
    // knowledge_map is the reference implementation; reflection was completed by Wave B.
    expect(ActivityConfig::normalize('knowledge_map', null))->toHaveKey('applied_contexts')
        ->and(ActivityConfig::normalize('reflection', ['prompt_ar' => 'س']))->toMatchArray(['prompt_ar' => 'س']);
});

// ─── StepController@show ──────────────────────────────────────────────────────

test('show returns the unified activity contract for every Wave A type', function () {
    $this->actingAs($this->student, 'sanctum');

    foreach (WAVE_A_CONFIG as $type => $expectedConfig) {
        $step = $this->steps[$type];

        $res = $this->getJson("/api/v1/student/journey/steps/{$step->id}")->assertOk();

        expect($res->json('data.activity.type'))->toBe($type)
            ->and($res->json('data.activity.id'))->toBe($step->id)
            ->and($res->json('data.activity.config'))->toBe($expectedConfig, $type)
            ->and($res->json('data.activity.grade'))->toBe(['lower' => 5, 'upper' => 10])
            ->and($res->json('data.activity.locked'))->toBeBool();
    }
});

test('show still returns the legacy step key alongside the activity contract', function () {
    // Wave A adds `activity`; it removes nothing. T18 does the cleanup.
    $this->actingAs($this->student, 'sanctum');
    $step = $this->steps['passport'];

    $this->getJson("/api/v1/student/journey/steps/{$step->id}")
        ->assertOk()
        ->assertJsonPath('data.step.id', $step->id)
        ->assertJsonPath('data.step.type', 'passport')
        ->assertJsonPath('data.step.title_ar', 'نشاط passport')
        ->assertJsonPath('data.step.grade_upper', 10)
        ->assertJsonStructure(['data' => ['step' => ['config_json'], 'submission', 'activity']]);
});

// ─── Looking is not touching ──────────────────────────────────────────────────

test('viewing a Wave A step repeatedly creates no extra records', function () {
    $this->actingAs($this->student, 'sanctum');

    foreach (array_keys(WAVE_A_CONFIG) as $type) {
        $step = $this->steps[$type];

        for ($i = 0; $i < 3; $i++) {
            $this->getJson("/api/v1/student/journey/steps/{$step->id}")->assertOk();
        }

        // show() opens a `not_started` submission row on first sight — pre-existing
        // behaviour shared by every activity type, and idempotent: three GETs still
        // leave exactly one row, still not started, with no content.
        $submissions = StepSubmission::where('step_id', $step->id)
            ->where('student_id', $this->student->id)
            ->get();

        expect($submissions)->toHaveCount(1, $type)
            ->and($submissions->first()->status)->toBe('not_started', $type)
            ->and($submissions->first()->content_json)->toBeNull($type)
            ->and($submissions->first()->grade_awarded)->toBeNull($type);
    }
});

test('viewing the passport step does not issue a passport', function () {
    $this->actingAs($this->student, 'sanctum');

    $this->getJson("/api/v1/student/journey/steps/{$this->steps['passport']->id}")->assertOk();
    $this->getJson("/api/v1/student/journey/steps/{$this->steps['badge']->id}")->assertOk();

    expect(PassportRecord::where('student_id', $this->student->id)->count())->toBe(0);
});

// ─── The student still cannot write to any of them ────────────────────────────

test('save and submit stay closed for every Wave A type', function () {
    $this->actingAs($this->student, 'sanctum');

    foreach (array_keys(WAVE_A_CONFIG) as $type) {
        $step = $this->steps[$type];

        $this->postJson("/api/v1/student/journey/steps/{$step->id}/save", ['text' => 'x'])
            ->assertStatus(422);
        $this->postJson("/api/v1/student/journey/steps/{$step->id}/submit", ['text' => 'x'])
            ->assertStatus(422);

        expect(StepSubmission::where('step_id', $step->id)->first()?->status)
            ->not->toBe('submitted', $type);
    }
});
