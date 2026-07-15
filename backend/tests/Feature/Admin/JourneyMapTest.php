<?php

use App\Models\Activity;
use App\Models\Journey;
use App\Models\JourneyPhase;
use App\Models\JourneyStation;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

/**
 * One journey shaped like the real one: a phase whose steps hang off a station,
 * a phase whose steps hang directly off the phase (station_id null), and an
 * external phase — which the admin map must still show.
 */
beforeEach(function () {
    $this->admin = User::factory()->admin()->create();
    $this->actingAs($this->admin, 'sanctum');

    $this->journey = Journey::create([
        'title_ar'  => 'رحلة المؤثر المهاري',
        'title_en'  => 'Journey',
        'is_active' => true,
    ]);

    // Phase 1 — steps nested under a station.
    $this->phaseWithStation = JourneyPhase::create([
        'journey_id'     => $this->journey->id,
        'title_ar'       => 'المرحلة الثانية',
        'title_en'       => 'Phase 2',
        'order'          => 1,
        'duration_hours' => 35,
    ]);
    $this->station = JourneyStation::create([
        'phase_id'       => $this->phaseWithStation->id,
        'title_ar'       => 'الاكتشاف والحافزية',
        'title_en'       => 'Discovery',
        'order'          => 1,
        'duration_hours' => 12,
    ]);
    $this->stationStep = Activity::create([
        'journey_id'  => $this->journey->id,
        'phase_id'    => $this->phaseWithStation->id,
        'station_id'  => $this->station->id,
        'title_ar'    => 'خطوة المحطة',
        'title_en'    => 'Station step',
        'type'        => 'reflection',
        'is_active'   => true,
        'is_primary'  => true,
        'grade_upper' => 60,
        'grade_lower' => 30,
        'order'       => 1,
    ]);

    // Phase 2 — a step attached directly to the phase (no station).
    $this->phaseWithActivities = JourneyPhase::create([
        'journey_id' => $this->journey->id,
        'title_ar'   => 'المرحلة الأولى: التهيئة والانطلاق',
        'title_en'   => 'Phase 1',
        'order'      => 2,
    ]);
    $this->phaseStep = Activity::create([
        'journey_id' => $this->journey->id,
        'phase_id'   => $this->phaseWithActivities->id,
        'station_id' => null,
        'title_ar'   => 'اللقاء التعريفي',
        'title_en'   => 'Intro',
        'type'       => 'attendance',
        'is_active'  => true,
        'order'      => 1,
    ]);

    $this->externalPhase = JourneyPhase::create([
        'journey_id'  => $this->journey->id,
        'title_ar'    => 'مرحلة خارجية',
        'title_en'    => 'External',
        'order'       => 3,
        'is_external' => true,
    ]);
});

test('the map returns every phase in order', function () {
    $phases = $this->getJson("/api/v1/admin/journeys/{$this->journey->id}/map")
        ->assertOk()
        ->assertJsonPath('data.journey.id', $this->journey->id)
        ->json('data.phases');

    expect($phases)->toHaveCount(3)
        ->and(collect($phases)->pluck('id')->all())->toBe([
            $this->phaseWithStation->id,
            $this->phaseWithActivities->id,
            $this->externalPhase->id,
        ]);
});

test('the map nests station steps under their station', function () {
    $phases = $this->getJson("/api/v1/admin/journeys/{$this->journey->id}/map")
        ->assertOk()
        ->json('data.phases');

    $phase = collect($phases)->firstWhere('id', $this->phaseWithStation->id);

    expect($phase['stations'])->toHaveCount(1)
        ->and($phase['stations'][0]['id'])->toBe($this->station->id)
        // duration_hours is a decimal column, so it serializes as '12.0', not 12.
        ->and((float) $phase['stations'][0]['duration_hours'])->toBe(12.0)
        ->and($phase['stations'][0]['steps'])->toHaveCount(1)
        ->and($phase['stations'][0]['steps'][0]['id'])->toBe($this->stationStep->id)
        ->and($phase['stations'][0]['steps'][0]['grade_upper'])->toBe(60);
});

test('the map includes phase-direct activities', function () {
    // This is the whole reason the endpoint exists: `show()` omits these, so a
    // roadmap built on it would silently drop every station-less step.
    $phases = $this->getJson("/api/v1/admin/journeys/{$this->journey->id}/map")
        ->assertOk()
        ->json('data.phases');

    $phase = collect($phases)->firstWhere('id', $this->phaseWithActivities->id);

    expect($phase['stations'])->toBeEmpty()
        ->and($phase['activities'])->toHaveCount(1)
        ->and($phase['activities'][0]['id'])->toBe($this->phaseStep->id)
        ->and($phase['activities'][0]['title_ar'])->toBe('اللقاء التعريفي');
});

test('a station step is not repeated in the phase activities', function () {
    $phases = $this->getJson("/api/v1/admin/journeys/{$this->journey->id}/map")
        ->assertOk()
        ->json('data.phases');

    $phase = collect($phases)->firstWhere('id', $this->phaseWithStation->id);

    // `activities` filters on station_id null; if that filter regressed, the
    // roadmap would render every station step twice.
    expect($phase['activities'])->toBeEmpty();
});

test('the map keeps external phases, unlike the student view', function () {
    $phases = $this->getJson("/api/v1/admin/journeys/{$this->journey->id}/map")
        ->assertOk()
        ->json('data.phases');

    $external = collect($phases)->firstWhere('id', $this->externalPhase->id);

    expect($external)->not->toBeNull()
        ->and($external['is_external'])->toBeTrue();
});

test('the structure view carries no per-student progress', function () {
    $phases = $this->getJson("/api/v1/admin/journeys/{$this->journey->id}/map")
        ->assertOk()
        ->json('data.phases');

    $step = collect($phases)->firstWhere('id', $this->phaseWithStation->id)['stations'][0]['steps'][0];

    expect($step['is_locked'])->toBeFalse()
        ->and($step['submission'])->toBeNull();
});

test('non-admin cannot read the journey map', function () {
    $teacher = User::factory()->teacher()->create();
    $this->actingAs($teacher, 'sanctum');

    $this->getJson("/api/v1/admin/journeys/{$this->journey->id}/map")->assertForbidden();
});
