<?php

use App\Domain\Journey\Services\StepLockResolver;
use App\Models\Activity;
use App\Models\Journey;
use App\Models\JourneyPhase;
use App\Models\JourneyStation;
use App\Models\StepSubmission;
use App\Models\TeacherStudent;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

/**
 * StepLockResolver is the single source of truth for step locking. These tests
 * pin its rule and assert that GET /student/journey reports exactly the same
 * lock as GET /student/journey/steps/{id} enforces — the two used to be
 * independent implementations, and a disagreement shows the student an open
 * step that then refuses to load.
 *
 * @see App\Domain\Journey\Services\StepLockResolver
 */
beforeEach(function () {
    $this->journey = Journey::create([
        'title_ar' => 'رحلة', 'title_en' => 'Journey', 'is_active' => true,
    ]);

    // Phase 1: station A (steps a1, a2) → station B (steps b1, b2) → phase activity p1.
    $this->phase1 = JourneyPhase::create([
        'journey_id' => $this->journey->id, 'title_ar' => 'المرحلة الأولى',
        'title_en' => 'Phase 1', 'order' => 1,
    ]);
    $this->stationA = JourneyStation::create([
        'phase_id' => $this->phase1->id, 'title_ar' => 'محطة أ', 'title_en' => 'A', 'order' => 1,
    ]);
    $this->stationB = JourneyStation::create([
        'phase_id' => $this->phase1->id, 'title_ar' => 'محطة ب', 'title_en' => 'B', 'order' => 2,
    ]);

    // Phase 2: station C (steps c1, c2) — proves progression resets per phase.
    $this->phase2 = JourneyPhase::create([
        'journey_id' => $this->journey->id, 'title_ar' => 'المرحلة الثانية',
        'title_en' => 'Phase 2', 'order' => 2,
    ]);
    $this->stationC = JourneyStation::create([
        'phase_id' => $this->phase2->id, 'title_ar' => 'محطة ج', 'title_en' => 'C', 'order' => 1,
    ]);

    $mk = function (string $key, ?JourneyStation $station, JourneyPhase $phase, int $order) {
        return Activity::create([
            'journey_id' => $this->journey->id,
            'phase_id' => $phase->id,
            'station_id' => $station?->id,
            'title_ar' => $key, 'title_en' => $key, 'type' => 'reflection',
            'is_active' => true, 'grade_upper' => 10, 'grade_lower' => 5, 'order' => $order,
        ]);
    };

    $this->a1 = $mk('a1', $this->stationA, $this->phase1, 1);
    $this->a2 = $mk('a2', $this->stationA, $this->phase1, 2);
    $this->b1 = $mk('b1', $this->stationB, $this->phase1, 1);
    $this->b2 = $mk('b2', $this->stationB, $this->phase1, 2);
    $this->p1 = $mk('p1', null, $this->phase1, 1);
    $this->c1 = $mk('c1', $this->stationC, $this->phase2, 1);
    $this->c2 = $mk('c2', $this->stationC, $this->phase2, 2);

    $this->teacher = User::factory()->teacher()->create();
    $this->student = User::factory()->student()->create();
    TeacherStudent::create(['teacher_id' => $this->teacher->id, 'student_id' => $this->student->id]);

    $this->resolver = app(StepLockResolver::class);
});

/** Approves a step out of band, exactly as the non-lock-aware paths do. */
function approve($test, Activity $step): void
{
    StepSubmission::updateOrCreate(
        ['step_id' => $step->id, 'student_id' => $test->student->id],
        ['status' => 'approved', 'grade_awarded' => 10, 'approved_at' => now()],
    );
}

function setStatus($test, Activity $step, string $status): void
{
    StepSubmission::updateOrCreate(
        ['step_id' => $step->id, 'student_id' => $test->student->id],
        ['status' => $status],
    );
}

/** Every step's `is_locked` from GET /student/journey, keyed by step id. */
function mapLocks($test): array
{
    $test->actingAs($test->student, 'sanctum');
    $data = $test->getJson('/api/v1/student/journey')->assertOk()->json('data');

    $locks = [];
    foreach ($data['phases'] as $phase) {
        foreach ($phase['stations'] as $station) {
            foreach ($station['steps'] as $step) {
                $locks[$step['id']] = $step['is_locked'];
            }
        }
        foreach ($phase['activities'] as $step) {
            $locks[$step['id']] = $step['is_locked'];
        }
    }

    return $locks;
}

// ─── The rule ─────────────────────────────────────────────────────────────────

test('the first step of a phase is always unlocked', function () {
    expect($this->resolver->isLocked($this->a1, $this->student->id))->toBeFalse();
});

test('the second step waits for its predecessor to be approved', function () {
    expect($this->resolver->isLocked($this->a2, $this->student->id))->toBeTrue();

    approve($this, $this->a1);

    expect($this->resolver->isLocked($this->a2, $this->student->id))->toBeFalse();
});

test('a submitted but unapproved predecessor does not unlock the next step', function () {
    setStatus($this, $this->a1, 'submitted');

    expect($this->resolver->isLocked($this->a2, $this->student->id))->toBeTrue();
});

test('progression carries across a station boundary within a phase', function () {
    // b1 follows a2 in phase order, so it needs a2 — not merely "station A done".
    expect($this->resolver->isLocked($this->b1, $this->student->id))->toBeTrue();

    approve($this, $this->a1);
    expect($this->resolver->isLocked($this->b1, $this->student->id))->toBeTrue();

    approve($this, $this->a2);
    expect($this->resolver->isLocked($this->b1, $this->student->id))->toBeFalse();
});

test('phase-level activities come after the stations in the same phase', function () {
    approve($this, $this->a1);
    approve($this, $this->a2);
    approve($this, $this->b1);

    expect($this->resolver->isLocked($this->p1, $this->student->id))->toBeTrue();

    approve($this, $this->b2);

    expect($this->resolver->isLocked($this->p1, $this->student->id))->toBeFalse();
});

test('progression resets at each phase — phase 2 opens without phase 1 finished', function () {
    // Nothing in phase 1 is approved, yet the first step of phase 2 is open.
    expect($this->resolver->isLocked($this->c1, $this->student->id))->toBeFalse();
    expect($this->resolver->isLocked($this->c2, $this->student->id))->toBeTrue();
});

test('an external phase is never gated', function () {
    $external = JourneyPhase::create([
        'journey_id' => $this->journey->id, 'title_ar' => 'خارجية',
        'title_en' => 'External', 'order' => 3, 'is_external' => true,
    ]);
    $e1 = Activity::create([
        'journey_id' => $this->journey->id, 'phase_id' => $external->id, 'station_id' => null,
        'title_ar' => 'e1', 'title_en' => 'e1', 'type' => 'reflection',
        'is_active' => true, 'order' => 1,
    ]);
    $e2 = Activity::create([
        'journey_id' => $this->journey->id, 'phase_id' => $external->id, 'station_id' => null,
        'title_ar' => 'e2', 'title_en' => 'e2', 'type' => 'reflection',
        'is_active' => true, 'order' => 2,
    ]);

    expect($this->resolver->isLocked($e1, $this->student->id))->toBeFalse();
    expect($this->resolver->isLocked($e2, $this->student->id))->toBeFalse();
});

test('an out-of-order approval unlocks only the step that directly follows it', function () {
    // Regression guard for the superseded inline pass, which latched a station-level
    // lock at station entry and so kept b2 locked even once b1 was approved.
    // Out-of-order approval is reachable: attendance, community bulk-approve and
    // assessment sync all approve without consulting a lock.
    approve($this, $this->b1);

    expect($this->resolver->isLocked($this->b2, $this->student->id))->toBeFalse();
    // a2 is untouched by b1's approval — it still waits on a1.
    expect($this->resolver->isLocked($this->a2, $this->student->id))->toBeTrue();
});

test('an inactive step is not gated', function () {
    $this->a2->update(['is_active' => false]);

    expect($this->resolver->isLocked($this->a2->fresh(), $this->student->id))->toBeFalse();
});

// ─── Parity: the map payload equals the resolver ──────────────────────────────

test('every step in GET /student/journey reports the resolver lock — nothing approved', function () {
    $locks = mapLocks($this);

    foreach ([$this->a1, $this->a2, $this->b1, $this->b2, $this->p1, $this->c1, $this->c2] as $step) {
        expect($locks[$step->id])
            ->toBe($this->resolver->isLocked($step, $this->student->id), "step {$step->title_ar}");
    }
});

test('every step in GET /student/journey reports the resolver lock — partway through', function () {
    approve($this, $this->a1);
    approve($this, $this->a2);
    setStatus($this, $this->b1, 'submitted');

    $locks = mapLocks($this);

    foreach ([$this->a1, $this->a2, $this->b1, $this->b2, $this->p1, $this->c1, $this->c2] as $step) {
        expect($locks[$step->id])
            ->toBe($this->resolver->isLocked($step, $this->student->id), "step {$step->title_ar}");
    }
});

test('every step in GET /student/journey reports the resolver lock — after an out-of-order approval', function () {
    approve($this, $this->b1);

    $locks = mapLocks($this);

    foreach ([$this->a1, $this->a2, $this->b1, $this->b2, $this->p1, $this->c1, $this->c2] as $step) {
        expect($locks[$step->id])
            ->toBe($this->resolver->isLocked($step, $this->student->id), "step {$step->title_ar}");
    }
});

test('the map lock matches what the step endpoint enforces', function () {
    approve($this, $this->a1);

    $locks = mapLocks($this);

    // a2 is open on the map, so its detail endpoint must agree.
    expect($locks[$this->a2->id])->toBeFalse();
    $this->actingAs($this->student, 'sanctum');
    $this->getJson("/api/v1/student/journey/steps/{$this->a2->id}")
        ->assertOk()
        ->assertJsonPath('data.activity.locked', false);

    // b1 is locked on the map, so the detail endpoint must report it locked too.
    expect($locks[$this->b1->id])->toBeTrue();
    $this->getJson("/api/v1/student/journey/steps/{$this->b1->id}")
        ->assertOk()
        ->assertJsonPath('data.activity.locked', true);
});

test('a station is locked exactly when its first step is', function () {
    $this->actingAs($this->student, 'sanctum');
    $data = $this->getJson('/api/v1/student/journey')->assertOk()->json('data');

    $phase1 = collect($data['phases'])->firstWhere('id', $this->phase1->id);
    $stationA = collect($phase1['stations'])->firstWhere('id', $this->stationA->id);
    $stationB = collect($phase1['stations'])->firstWhere('id', $this->stationB->id);

    expect($stationA['is_locked'])->toBeFalse();   // a1 is open
    expect($stationB['is_locked'])->toBeTrue();    // b1 waits on a2
});
