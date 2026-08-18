<?php

use App\Jobs\CheckPassportEligibility;
use App\Mail\BadgeIssuedMail;
use App\Mail\PassportIssuedMail;
use App\Models\Activity;
use App\Models\Journey;
use App\Models\JourneyPhase;
use App\Models\JourneyStation;
use App\Models\PassportRecord;
use App\Models\StepSubmission;
use App\Models\User;
use App\Notifications\GenericNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Queue;

uses(RefreshDatabase::class);

/**
 * Minimal finished journey: one active, actionable, graded step in a non-external
 * phase, approved for $student with $grade points. That satisfies the job's
 * completion gate (every actionable step approved) and scores $grade.
 *
 * Uniquely named — Pest loads every Feature file into one process, so a generic
 * name would collide with the existing file-scope helpers in other suites.
 */
function pbnFinishedJourney(User $student, int $grade, int $passport = 50, int $badge = 90): Journey
{
    $journey = Journey::create([
        'title_ar'           => 'رحلة قياس',
        'title_en'           => 'Test Journey',
        'is_active'          => true,
        'passport_threshold' => $passport,
        'badge_threshold'    => $badge,
    ]);

    $phase = JourneyPhase::create([
        'journey_id' => $journey->id, 'title_ar' => 'مرحلة 1', 'title_en' => 'Phase 1', 'order' => 1,
    ]);
    $station = JourneyStation::create([
        'phase_id' => $phase->id, 'title_ar' => 'محطة 1', 'title_en' => 'Station 1', 'order' => 1,
    ]);
    $step = Activity::create([
        'journey_id'  => $journey->id,
        'station_id'  => $station->id,
        'title_ar'    => 'خطوة قياس',
        'title_en'    => 'Test step',
        'type'        => 'reflection',
        'is_active'   => true,
        'is_primary'  => true,
        'grade_upper' => 100,
        'grade_lower' => 50,
        'order'       => 1,
    ]);

    StepSubmission::create([
        'step_id'       => $step->id,
        'student_id'    => $student->id,
        'status'        => 'approved',
        'grade_awarded' => $grade,
        'approved_at'   => now(),
    ]);

    return $journey;
}

/** Count the GenericNotifications of a given type sent to a notifiable, under Notification::fake(). */
function pbnSentTypeCount(User $user, string $type): int
{
    $count = 0;
    Notification::assertSentTo($user, GenericNotification::class, function ($n) use ($type, &$count) {
        if ($n->type === $type) {
            $count++;
        }

        return true;
    });

    return $count;
}

// ─── Passport ────────────────────────────────────────────────────────────────

test('issuing a passport notifies the student and emails them once', function () {
    Queue::fake();
    Notification::fake();
    Mail::fake();
    config(['app.frontend_url' => 'https://example.test']);

    $student = User::factory()->student()->create();
    pbnFinishedJourney($student, 60); // >= passport (50), < badge (90)

    (new CheckPassportEligibility($student->id))->handle();

    $record = PassportRecord::where('student_id', $student->id)->first();
    expect($record)->not->toBeNull();
    expect($record->passport_notified_at)->not->toBeNull();

    Notification::assertSentTo($student, GenericNotification::class, fn ($n) => $n->type === 'passport');
    Mail::assertSent(PassportIssuedMail::class);

    // Re-running the job (it fires on every approval) sends nothing more.
    (new CheckPassportEligibility($student->id))->handle();

    expect(pbnSentTypeCount($student, 'passport'))->toBe(1);
    Mail::assertSent(PassportIssuedMail::class, 1);
});

test('the passport email renders with a working passport link', function () {
    // Mail::fake() records the mailable without ever calling build(), so a broken
    // blade or a null frontend_url would pass assertSent silently. Render for real.
    config(['app.frontend_url' => 'https://example.test']);

    $student = User::factory()->student()->create(['name' => 'طالب القياس']);
    $record  = PassportRecord::create([
        'student_id'       => $student->id,
        'score_percentage' => 60,
        'total_score'      => 60,
        'has_badge'        => false,
        'issued_at'        => now(),
        'fields_json'      => ['domain' => 'المهارات الذهنية'],
    ]);

    $html = (new PassportIssuedMail($record))->render();

    expect($html)->toContain('https://example.test/passport/'.$record->uuid);
    expect($html)->toContain('طالب القياس');
    expect($html)->toContain('المهارات الذهنية');
    expect($html)->toContain('dir="rtl"');
});

// ─── Badge ───────────────────────────────────────────────────────────────────

test('crossing the badge threshold notifies and emails the badge once', function () {
    Queue::fake();
    Notification::fake();
    Mail::fake();
    config(['app.frontend_url' => 'https://example.test']);

    $student = User::factory()->student()->create();
    pbnFinishedJourney($student, 100); // >= badge (90)

    (new CheckPassportEligibility($student->id))->handle();

    $record = PassportRecord::where('student_id', $student->id)->first();
    expect((bool) $record->has_badge)->toBeTrue();
    expect($record->badge_notified_at)->not->toBeNull();

    Notification::assertSentTo($student, GenericNotification::class, fn ($n) => $n->type === 'badge');
    Mail::assertSent(BadgeIssuedMail::class);

    (new CheckPassportEligibility($student->id))->handle();

    expect(pbnSentTypeCount($student, 'badge'))->toBe(1);
    expect(pbnSentTypeCount($student, 'passport'))->toBe(1);
    Mail::assertSent(BadgeIssuedMail::class, 1);
});

test('the badge email renders and omits the image when no badge art is resolved', function () {
    config(['app.frontend_url' => 'https://example.test']);

    $student = User::factory()->student()->create(['name' => 'طالب الشارة']);
    $record  = PassportRecord::create([
        'student_id'       => $student->id,
        'score_percentage' => 100,
        'total_score'      => 100,
        'has_badge'        => true,
        'issued_at'        => now(),
        'fields_json'      => ['domain' => 'المهارات الذهنية'],
    ]);

    $html = (new BadgeIssuedMail($record))->render();

    expect($html)->toContain('https://example.test/passport/'.$record->uuid);
    expect($html)->toContain('طالب الشارة');
    expect($html)->toContain('dir="rtl"');
    expect($html)->not->toContain('<img'); // badge_path is null here

    // With badge art resolved, the image is embedded.
    $record->update(['badge_path' => 'badges/influencer.png']);
    expect((new BadgeIssuedMail($record->fresh()))->render())->toContain('badges/influencer.png');
});

test('a student below the badge threshold gets no badge alert', function () {
    Queue::fake();
    Notification::fake();
    Mail::fake();

    $student = User::factory()->student()->create();
    pbnFinishedJourney($student, 60); // >= passport, < badge

    (new CheckPassportEligibility($student->id))->handle();

    expect(PassportRecord::where('student_id', $student->id)->first()->badge_notified_at)->toBeNull();
    expect(pbnSentTypeCount($student, 'badge'))->toBe(0);
    Mail::assertNotSent(BadgeIssuedMail::class);
});

// ─── Teacher journey-complete ────────────────────────────────────────────────
//
// NOTE: these tests deliberately do NOT call Notification::fake(). The teacher
// guard is a lookup against the real `notifications` table, and the fake never
// writes it — under a fake the guard can never see the first row and every
// re-run would send again. Let the database channel run for real (sync queue)
// and assert on the table itself.

test('the assigned teacher is told once when the student finishes the journey', function () {
    Queue::fake();
    Mail::fake();

    $teacher = User::factory()->teacher()->create();
    $student = User::factory()->student()->create(['name' => 'سارة']);
    DB::table('teacher_student')->insert([
        'teacher_id'  => $teacher->id,
        'student_id'  => $student->id,
        'assigned_at' => now(),
    ]);

    pbnFinishedJourney($student, 60);

    (new CheckPassportEligibility($student->id))->handle();
    (new CheckPassportEligibility($student->id))->handle();

    $rows = DB::table('notifications')
        ->where('notifiable_id', $teacher->id)
        ->where('notifiable_type', User::class)
        ->where('data->type', 'journey_complete')
        ->get();

    expect($rows)->toHaveCount(1);

    $data = json_decode($rows->first()->data, true);
    expect($data['student_id'])->toBe($student->id);
    expect($data['link'])->toBe('/teacher/journey/students/'.$student->id);
    expect($data['description'])->toContain('سارة');
});

test('a finished but below-threshold student still alerts the teacher and gets no passport', function () {
    Queue::fake();
    Mail::fake();

    $teacher = User::factory()->teacher()->create();
    $student = User::factory()->student()->create();
    DB::table('teacher_student')->insert([
        'teacher_id'  => $teacher->id,
        'student_id'  => $student->id,
        'assigned_at' => now(),
    ]);

    pbnFinishedJourney($student, 10, passport: 50); // finished, but 10 < 50

    (new CheckPassportEligibility($student->id))->handle();

    // Teacher hears about the completion...
    expect(DB::table('notifications')
        ->where('notifiable_id', $teacher->id)
        ->where('data->type', 'journey_complete')
        ->count())->toBe(1);

    // ...but no passport was issued, so the student gets nothing.
    expect(PassportRecord::where('student_id', $student->id)->exists())->toBeFalse();
    expect(DB::table('notifications')
        ->where('notifiable_id', $student->id)
        ->whereIn('data->type', ['passport', 'badge'])
        ->count())->toBe(0);
    Mail::assertNotSent(PassportIssuedMail::class);
});

test('a student with no assigned teacher finishes the journey without error', function () {
    Queue::fake();
    Mail::fake();

    $student = User::factory()->student()->create();
    pbnFinishedJourney($student, 100); // clears both thresholds

    (new CheckPassportEligibility($student->id))->handle();

    // The passport still issues; every teacher-facing alert simply no-ops.
    expect(PassportRecord::where('student_id', $student->id)->exists())->toBeTrue();
    expect(DB::table('notifications')
        ->whereIn('data->type', ['journey_complete', 'passport_student', 'badge_student'])
        ->count())->toBe(0);
});

// ─── Teacher passport / badge ────────────────────────────────────────────────
//
// Same contract as journey-complete above, and the same testing caveat: the
// once-guard reads the real `notifications` table, so these must NOT fake the
// notification channel. The teacher types are deliberately distinct from the
// student's `passport` / `badge` so the two never collide in that guard.

/** Rows of a given notification type written to a user's real inbox. */
function pbnTeacherRows(User $teacher, string $type)
{
    return DB::table('notifications')
        ->where('notifiable_id', $teacher->id)
        ->where('notifiable_type', User::class)
        ->where('data->type', $type)
        ->get();
}

test('issuing a passport tells the assigned teacher once', function () {
    Queue::fake();
    Mail::fake();

    $teacher = User::factory()->teacher()->create();
    $student = User::factory()->student()->create(['name' => 'سارة']);
    DB::table('teacher_student')->insert([
        'teacher_id' => $teacher->id, 'student_id' => $student->id, 'assigned_at' => now(),
    ]);

    pbnFinishedJourney($student, 60); // >= passport (50), < badge (90)

    (new CheckPassportEligibility($student->id))->handle();
    (new CheckPassportEligibility($student->id))->handle();

    $rows = pbnTeacherRows($teacher, 'passport_student');
    expect($rows)->toHaveCount(1);

    $data = json_decode($rows->first()->data, true);
    expect($data['student_id'])->toBe($student->id);
    expect($data['link'])->toBe('/teacher/journey/students/'.$student->id);
    expect($data['description'])->toContain('سارة');

    // The student's own alert is untouched by the teacher's.
    expect(DB::table('notifications')
        ->where('notifiable_id', $student->id)
        ->where('data->type', 'passport')
        ->count())->toBe(1);
});

test('crossing the badge threshold tells the teacher about the badge too', function () {
    Queue::fake();
    Mail::fake();

    $teacher = User::factory()->teacher()->create();
    $student = User::factory()->student()->create(['name' => 'ريم']);
    DB::table('teacher_student')->insert([
        'teacher_id' => $teacher->id, 'student_id' => $student->id, 'assigned_at' => now(),
    ]);

    pbnFinishedJourney($student, 100); // >= badge (90)

    (new CheckPassportEligibility($student->id))->handle();
    (new CheckPassportEligibility($student->id))->handle();

    expect(pbnTeacherRows($teacher, 'badge_student'))->toHaveCount(1);
    expect(pbnTeacherRows($teacher, 'passport_student'))->toHaveCount(1);

    $data = json_decode(pbnTeacherRows($teacher, 'badge_student')->first()->data, true);
    expect($data['student_id'])->toBe($student->id);
    expect($data['link'])->toBe('/teacher/journey/students/'.$student->id);
    expect($data['description'])->toContain('ريم');
});

test('a teacher hears about the passport but not a badge the student never earned', function () {
    Queue::fake();
    Mail::fake();

    $teacher = User::factory()->teacher()->create();
    $student = User::factory()->student()->create();
    DB::table('teacher_student')->insert([
        'teacher_id' => $teacher->id, 'student_id' => $student->id, 'assigned_at' => now(),
    ]);

    pbnFinishedJourney($student, 60); // >= passport, < badge

    (new CheckPassportEligibility($student->id))->handle();

    expect(pbnTeacherRows($teacher, 'passport_student'))->toHaveCount(1);
    expect(pbnTeacherRows($teacher, 'badge_student'))->toHaveCount(0);
});

test('a below-threshold student raises no teacher passport alert', function () {
    Queue::fake();
    Mail::fake();

    $teacher = User::factory()->teacher()->create();
    $student = User::factory()->student()->create();
    DB::table('teacher_student')->insert([
        'teacher_id' => $teacher->id, 'student_id' => $student->id, 'assigned_at' => now(),
    ]);

    pbnFinishedJourney($student, 10, passport: 50); // finished, but no passport

    (new CheckPassportEligibility($student->id))->handle();

    expect(pbnTeacherRows($teacher, 'passport_student'))->toHaveCount(0);
    expect(pbnTeacherRows($teacher, 'badge_student'))->toHaveCount(0);
    // The completion alert is a separate event and still fires.
    expect(pbnTeacherRows($teacher, 'journey_complete'))->toHaveCount(1);
});

// ─── Best-effort contract ────────────────────────────────────────────────────

test('a mail failure never fails the job and never marks the alert as sent', function () {
    Queue::fake();
    Notification::fake();
    config(['app.frontend_url' => 'https://example.test']);

    Mail::shouldReceive('to')->andThrow(new RuntimeException('SMTP down'));

    $student = User::factory()->student()->create();
    pbnFinishedJourney($student, 60);

    (new CheckPassportEligibility($student->id))->handle();

    // The record and PDF are the source of truth — they survive a mail outage.
    $record = PassportRecord::where('student_id', $student->id)->first();
    expect($record)->not->toBeNull();

    // The stamp is only written after a successful send, so the alert retries later.
    expect($record->passport_notified_at)->toBeNull();
});
