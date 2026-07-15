<?php

use App\Models\Activity;
use App\Models\Journey;
use App\Models\JourneyPhase;
use App\Models\JourneyStation;
use App\Models\StepSubmission;
use App\Models\TeacherStudent;
use App\Models\User;
use App\Notifications\GenericNotification;
use Illuminate\Contracts\Notifications\Dispatcher;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;

uses(RefreshDatabase::class);

/**
 * A single reflection step under an active journey, plus a student assigned to a
 * facilitator. `reflection` keeps validateContent() down to a required text body,
 * so these tests exercise the notification path and nothing else.
 */
beforeEach(function () {
    Notification::fake();

    $journey = Journey::create([
        'title_ar'           => 'رحلة المؤثر المهاري',
        'title_en'           => 'Journey',
        'is_active'          => true,
        'passport_threshold' => 50,
        'badge_threshold'    => 90,
    ]);
    $phase = JourneyPhase::create([
        'journey_id' => $journey->id, 'title_ar' => 'مرحلة', 'title_en' => 'Phase', 'order' => 1,
    ]);
    $station = JourneyStation::create([
        'phase_id' => $phase->id, 'title_ar' => 'محطة', 'title_en' => 'Station', 'order' => 1,
    ]);

    $this->step = Activity::create([
        'journey_id' => $journey->id, 'phase_id' => $phase->id, 'station_id' => $station->id,
        'title_ar' => 'تأمل', 'title_en' => 'Reflection', 'type' => 'reflection',
        'is_active' => true, 'is_primary' => false,
        'grade_upper' => 40, 'grade_lower' => 20, 'order' => 1,
    ]);

    $this->teacher = User::factory()->teacher()->create();
    $this->student = User::factory()->student()->create(['name' => 'سارة']);
    TeacherStudent::create(['teacher_id' => $this->teacher->id, 'student_id' => $this->student->id]);

    $this->body = ['text' => 'هذا نص التأمل الخاص بالطالب.'];
});

// ─── Submit → teacher ─────────────────────────────────────────────────────────

test('submitting a step notifies the assigned teacher and links to the queue', function () {
    $this->actingAs($this->student, 'sanctum')
        ->postJson("/api/v1/student/journey/steps/{$this->step->id}/submit", $this->body)
        ->assertOk();

    Notification::assertSentTo(
        $this->teacher,
        GenericNotification::class,
        fn (GenericNotification $n) => $n->type === 'activity'
            && str_contains($n->title, 'الاعتماد')
            && str_contains($n->description, 'سارة')
            && str_contains($n->description, 'تأمل')
            && $n->link === '/teacher/journey/queue'
    );
});

/**
 * Constraint 4: only a genuine transition to `submitted` notifies. The second
 * submit rewrites the same status, so the teacher must not be told twice.
 */
test('re-submitting an already-submitted step does not notify the teacher again', function () {
    $this->actingAs($this->student, 'sanctum');

    $this->postJson("/api/v1/student/journey/steps/{$this->step->id}/submit", $this->body)->assertOk();
    $this->postJson("/api/v1/student/journey/steps/{$this->step->id}/submit", [
        'text' => 'نص محدث بعد إعادة التسليم.',
    ])->assertOk();

    Notification::assertSentToTimes($this->teacher, GenericNotification::class, 1);
});

test('a student with no assigned teacher can submit without a notification or an error', function () {
    $orphan = User::factory()->student()->create();

    $this->actingAs($orphan, 'sanctum')
        ->postJson("/api/v1/student/journey/steps/{$this->step->id}/submit", $this->body)
        ->assertOk();

    Notification::assertNothingSentTo($this->teacher);
    Notification::assertNothingSent();
});

// ─── Approve / revise → student ───────────────────────────────────────────────

test('approving a submission notifies the student and links to that step', function () {
    $this->actingAs($this->student, 'sanctum')
        ->postJson("/api/v1/student/journey/steps/{$this->step->id}/submit", $this->body)
        ->assertOk();

    $sub = StepSubmission::firstOrFail();

    $this->actingAs($this->teacher, 'sanctum')
        ->postJson("/api/v1/teacher/journey/submissions/{$sub->id}/approve", ['tier' => 'upper'])
        ->assertOk();

    Notification::assertSentTo(
        $this->student,
        GenericNotification::class,
        fn (GenericNotification $n) => $n->type === 'activity'
            && str_contains($n->title, 'اعتماد')
            && str_contains($n->description, 'تأمل')
            && $n->link === "/journey/steps/{$this->step->id}"
    );
});

test('sending a submission back for revision notifies the student', function () {
    $this->actingAs($this->student, 'sanctum')
        ->postJson("/api/v1/student/journey/steps/{$this->step->id}/submit", $this->body)
        ->assertOk();

    $sub = StepSubmission::firstOrFail();

    $this->actingAs($this->teacher, 'sanctum')
        ->postJson("/api/v1/teacher/journey/submissions/{$sub->id}/revise", ['note_ar' => 'يرجى التعديل.'])
        ->assertOk();

    Notification::assertSentTo(
        $this->student,
        GenericNotification::class,
        fn (GenericNotification $n) => $n->type === 'activity'
            && str_contains($n->title, 'تعديل')
            && str_contains($n->description, 'تأمل')
            && $n->link === "/journey/steps/{$this->step->id}"
    );
});

// ─── Best-effort delivery ─────────────────────────────────────────────────────

/**
 * A dead notification channel must never 500 the request the user actually made:
 * the submit still persists, and the approve still grades + dispatches the
 * passport check.
 */
test('a failing notifier never breaks submit or approve', function () {
    $this->mock(Dispatcher::class, function ($mock) {
        $mock->shouldReceive('send')->andThrow(new RuntimeException('channel down'));
    });

    $this->actingAs($this->student, 'sanctum')
        ->postJson("/api/v1/student/journey/steps/{$this->step->id}/submit", $this->body)
        ->assertOk();

    $sub = StepSubmission::firstOrFail();
    expect($sub->status)->toBe('submitted');

    $this->actingAs($this->teacher, 'sanctum')
        ->postJson("/api/v1/teacher/journey/submissions/{$sub->id}/approve", ['tier' => 'upper'])
        ->assertOk();

    expect($sub->fresh()->status)->toBe('approved')
        ->and($sub->fresh()->grade_awarded)->toBe(40);
});
