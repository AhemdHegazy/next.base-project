<?php

use App\Domain\Journey\Services\StudentJourneyProgress;
use App\Models\Activity;
use App\Models\Journey;
use App\Models\JourneyPhase;
use App\Models\JourneyStation;
use App\Models\StepSubmission;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

/**
 * One active journey with a single phase holding a station of three steps.
 * There are no journey factories in this repo, so the tree is built with
 * explicit ::create() calls (same pattern as Admin/JourneyOverviewTest).
 */
beforeEach(function () {
    $this->student = User::factory()->student()->create();

    $this->journey = Journey::create([
        'title_ar'           => 'رحلة المؤثر المهاري',
        'title_en'           => 'Journey',
        'is_active'          => true,
        'passport_threshold' => 50,
        'badge_threshold'    => 90,
    ]);

    $this->phase = JourneyPhase::create([
        'journey_id' => $this->journey->id,
        'title_ar'   => 'المرحلة الأولى',
        'title_en'   => 'Phase 1',
        'order'      => 1,
    ]);

    $this->station = JourneyStation::create([
        'phase_id' => $this->phase->id,
        'title_ar' => 'محطة 1',
        'title_en' => 'Station 1',
        'order'    => 1,
    ]);

    $this->makeStep = fn (string $title, int $order, ?int $stationId) => Activity::create([
        'journey_id'  => $this->journey->id,
        'phase_id'    => $this->phase->id,
        'station_id'  => $stationId,
        'title_ar'    => $title,
        'title_en'    => $title,
        'type'        => 'reflection',
        'is_active'   => true,
        'grade_upper' => 10,
        'grade_lower' => 5,
        'order'       => $order,
    ]);

    // Three station steps: one approved, one submitted, one never started.
    $this->approved  = ($this->makeStep)('خطوة معتمدة', 1, $this->station->id);
    $this->submitted = ($this->makeStep)('خطوة مرسلة', 2, $this->station->id);
    ($this->makeStep)('خطوة لم تبدأ', 3, $this->station->id);

    StepSubmission::create([
        'step_id'       => $this->approved->id,
        'student_id'    => $this->student->id,
        'status'        => 'approved',
        'grade_awarded' => 10,
        'approved_at'   => now(),
    ]);

    StepSubmission::create([
        'step_id'    => $this->submitted->id,
        'student_id' => $this->student->id,
        'status'     => 'submitted',
    ]);
});

it('counts a station as total/finished/awaiting/remaining', function () {
    $data = app(StudentJourneyProgress::class)->build($this->student);

    expect($data['phases'][0]['stations'][0]['counts'])->toBe([
        'total'     => 3,
        'finished'  => 1,
        'awaiting'  => 1,
        'remaining' => 2,
    ]);
});

it('aggregates the same counts at phase and top level', function () {
    $data = app(StudentJourneyProgress::class)->build($this->student);

    $expected = ['total' => 3, 'finished' => 1, 'awaiting' => 1, 'remaining' => 2];

    expect($data['phases'][0]['counts'])->toBe($expected)
        ->and($data['counts'])->toBe($expected);
});

it('treats in_progress steps as remaining, not finished', function () {
    StepSubmission::where('step_id', $this->submitted->id)->update(['status' => 'in_progress']);

    $data = app(StudentJourneyProgress::class)->build($this->student);

    expect($data['phases'][0]['stations'][0]['counts'])->toBe([
        'total'     => 3,
        'finished'  => 1,
        'awaiting'  => 0,
        'remaining' => 2,
    ]);
});

it('adds station-less phase activities to the phase counts without double counting', function () {
    // phase-level activity (station_id null) — belongs to $phase->activities, not to any station.
    $activity = ($this->makeStep)('نشاط المرحلة', 4, null);

    StepSubmission::create([
        'step_id'       => $activity->id,
        'student_id'    => $this->student->id,
        'status'        => 'approved',
        'grade_awarded' => 10,
        'approved_at'   => now(),
    ]);

    $data = app(StudentJourneyProgress::class)->build($this->student);

    // Station is untouched by the phase activity.
    expect($data['phases'][0]['stations'][0]['counts']['total'])->toBe(3)
        ->and($data['phases'][0]['activities'])->toHaveCount(1);

    // Phase = 3 station steps + 1 activity, counted exactly once each.
    expect($data['phases'][0]['counts'])->toBe([
        'total'     => 4,
        'finished'  => 2,
        'awaiting'  => 1,
        'remaining' => 2,
    ])->and($data['counts'])->toBe($data['phases'][0]['counts']);
});

it('keeps the top level equal to the sum of every phase', function () {
    $otherPhase = JourneyPhase::create([
        'journey_id' => $this->journey->id,
        'title_ar'   => 'المرحلة الثانية',
        'title_en'   => 'Phase 2',
        'order'      => 2,
    ]);
    $otherStation = JourneyStation::create([
        'phase_id' => $otherPhase->id,
        'title_ar' => 'محطة 2',
        'title_en' => 'Station 2',
        'order'    => 1,
    ]);
    Activity::create([
        'journey_id'  => $this->journey->id,
        'phase_id'    => $otherPhase->id,
        'station_id'  => $otherStation->id,
        'title_ar'    => 'خطوة أخرى',
        'title_en'    => 'Other step',
        'type'        => 'reflection',
        'is_active'   => true,
        'grade_upper' => 10,
        'order'       => 1,
    ]);

    $data = app(StudentJourneyProgress::class)->build($this->student);

    foreach (['total', 'finished', 'awaiting', 'remaining'] as $key) {
        $sum = collect($data['phases'])->sum(fn ($phase) => $phase['counts'][$key]);
        expect($data['counts'][$key])->toBe($sum);
    }

    expect($data['counts']['total'])->toBe(4);
});

it('ignores inactive steps in the counts', function () {
    Activity::create([
        'journey_id'  => $this->journey->id,
        'phase_id'    => $this->phase->id,
        'station_id'  => $this->station->id,
        'title_ar'    => 'خطوة معطلة',
        'title_en'    => 'Inactive step',
        'type'        => 'reflection',
        'is_active'   => false,
        'grade_upper' => 10,
        'order'       => 9,
    ]);

    $data = app(StudentJourneyProgress::class)->build($this->student);

    expect($data['phases'][0]['stations'][0]['counts']['total'])->toBe(3);
});

it('returns zeroed counts when no journey is active', function () {
    $this->journey->update(['is_active' => false]);

    $data = app(StudentJourneyProgress::class)->build($this->student);

    expect($data['journey'])->toBeNull()
        ->and($data['counts'])->toBe([
            'total'     => 0,
            'finished'  => 0,
            'awaiting'  => 0,
            'remaining' => 0,
        ]);
});
