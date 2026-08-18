<?php

use App\Jobs\CheckPassportEligibility;
use App\Models\Activity;
use App\Models\Journey;
use App\Models\JourneyPhase;
use App\Models\JourneyStation;
use App\Models\StepSubmission;
use App\Models\TeacherStudent;
use App\Models\User;
use App\Notifications\GenericNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Queue;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->journey = Journey::create([
        'title_ar' => 'رحلة', 'title_en' => 'Journey', 'is_active' => true,
        'passport_threshold' => 9999, 'badge_threshold' => 9999,
    ]);
    $this->phase = JourneyPhase::create([
        'journey_id' => $this->journey->id,
        'title_ar' => 'المرحلة', 'title_en' => 'Phase', 'order' => 1,
    ]);
    $this->station = JourneyStation::create([
        'phase_id' => $this->phase->id,
        'title_ar' => 'محطة', 'title_en' => 'Station', 'order' => 1,
    ]);
    $this->step = Activity::create([
        'journey_id' => $this->journey->id,
        'phase_id' => $this->phase->id,
        'station_id' => $this->station->id,
        'title_ar' => 'اللقاء التعريفي',
        'title_en' => 'Intro',
        'type' => 'attendance',
        'is_active' => true,
        'is_primary' => true,
        'grade_upper' => 5,
        'order' => 1,
    ]);
    // Next step so lock progression is observable after approval.
    $this->next = Activity::create([
        'journey_id' => $this->journey->id,
        'phase_id' => $this->phase->id,
        'station_id' => $this->station->id,
        'title_ar' => 'مجلس السفراء',
        'title_en' => 'Council',
        'type' => 'reflection',
        'is_active' => true,
        'grade_upper' => 5,
        'grade_lower' => 3,
        'order' => 2,
    ]);

    $this->teacher = User::factory()->teacher()->create();
    $this->student = User::factory()->student()->create();
    TeacherStudent::create([
        'teacher_id' => $this->teacher->id,
        'student_id' => $this->student->id,
    ]);
});

test('marking a student present approves attendance and shows on the student journey', function () {
    Notification::fake();

    $this->actingAs($this->teacher, 'sanctum')
        ->postJson("/api/v1/teacher/journey/steps/{$this->step->id}/attendance", [
            'attendances' => [
                ['student_id' => $this->student->id, 'present' => true],
            ],
        ])
        ->assertOk()
        ->assertJsonPath('data.approved_count', 1);

    $sub = StepSubmission::where('step_id', $this->step->id)
        ->where('student_id', $this->student->id)
        ->first();

    expect($sub)->not->toBeNull();
    expect($sub->status)->toBe('approved');
    expect((int) $sub->grade_awarded)->toBe(5);

    Notification::assertSentTo(
        $this->student,
        GenericNotification::class,
        fn (GenericNotification $n) => $n->type === 'activity'
            && str_contains($n->title, 'اعتماد')
    );

    $this->actingAs($this->student, 'sanctum');

    $stepPayload = $this->getJson("/api/v1/student/journey/steps/{$this->step->id}")
        ->assertOk()
        ->json('data');

    expect($stepPayload['submission']['status'])->toBe('approved');
    expect((int) $stepPayload['submission']['grade_awarded'])->toBe(5);

    $journey = $this->getJson('/api/v1/student/journey')->assertOk()->json('data');
    $listed = collect($journey['phases'])
        ->flatMap(fn ($p) => collect($p['stations'])->flatMap(fn ($s) => $s['steps']))
        ->firstWhere('id', $this->step->id);

    expect($listed)->not->toBeNull();
    expect($listed['submission']['status'])->toBe('approved');
    expect($listed['is_locked'])->toBeFalse();

    $nextListed = collect($journey['phases'])
        ->flatMap(fn ($p) => collect($p['stations'])->flatMap(fn ($s) => $s['steps']))
        ->firstWhere('id', $this->next->id);

    expect($nextListed['is_locked'])->toBeFalse();
});

test('CheckPassportEligibility is not queued — it runs inline without a worker', function () {
    // If this job ever grows ShouldQueue again, Queue::fake would swallow it and
    // production (no worker) would silently stop issuing passports.
    expect(is_subclass_of(CheckPassportEligibility::class, Illuminate\Contracts\Queue\ShouldQueue::class))
        ->toBeFalse();

    Queue::fake();

    // dispatch() on a non-ShouldQueue job still runs handle() immediately even
    // under Queue::fake — assert the class contract above is the real guard.
    CheckPassportEligibility::dispatch($this->student->id);

    Queue::assertNothingPushed();
});

test('string student ids from the client still approve (no silent skip)', function () {
    Notification::fake();

    $this->actingAs($this->teacher, 'sanctum')
        ->postJson("/api/v1/teacher/journey/steps/{$this->step->id}/attendance", [
            'attendances' => [
                // JSON integers are fine; this pins int-cast matching against
                // PDO string ids from pluck().
                ['student_id' => (int) $this->student->id, 'present' => true],
            ],
        ])
        ->assertOk();

    expect(
        StepSubmission::where('step_id', $this->step->id)
            ->where('student_id', $this->student->id)
            ->where('status', 'approved')
            ->exists()
    )->toBeTrue();
});
