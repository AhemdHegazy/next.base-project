<?php

use App\Models\Activity;
use App\Models\Journey;
use App\Models\JourneyPhase;
use App\Models\JourneyStation;
use App\Models\StepSubmission;
use App\Models\TeacherStudent;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;

uses(RefreshDatabase::class);

/**
 * Approving a step can leave the student's frontier on an attendance step —
 * one only the facilitator can clear, so the student is stuck until told.
 * SubmissionController::notifyTeacherAttendanceDue covers that case.
 *
 * These tests deliberately do NOT call Notification::fake(): the once-guard is a
 * lookup against the real `notifications` table, and a fake never writes it, so
 * under a fake the guard could never see the first row. Let the database channel
 * run for real and assert on the table.
 */
beforeEach(function () {
    $this->journey = Journey::create([
        'title_ar' => 'رحلة', 'title_en' => 'Journey', 'is_active' => true,
        'passport_threshold' => 9999, 'badge_threshold' => 9999,
    ]);
    $phase = JourneyPhase::create([
        'journey_id' => $this->journey->id, 'title_ar' => 'المرحلة', 'title_en' => 'Phase', 'order' => 1,
    ]);
    $station = JourneyStation::create([
        'phase_id' => $phase->id, 'title_ar' => 'محطة', 'title_en' => 'Station', 'order' => 1,
    ]);

    // Step 1 the student submits, step 2 the facilitator must clear.
    $this->reflection = Activity::create([
        'journey_id' => $this->journey->id, 'phase_id' => $phase->id, 'station_id' => $station->id,
        'title_ar' => 'تأمل', 'title_en' => 'Reflection', 'type' => 'reflection',
        'is_active' => true, 'is_primary' => false,
        'grade_upper' => 40, 'grade_lower' => 20, 'order' => 1,
    ]);
    $this->attendance = Activity::create([
        'journey_id' => $this->journey->id, 'phase_id' => $phase->id, 'station_id' => $station->id,
        'title_ar' => 'اللقاء التعريفي', 'title_en' => 'Intro', 'type' => 'attendance',
        'is_active' => true, 'is_primary' => true,
        'grade_upper' => 5, 'order' => 2,
    ]);

    $this->teacher = User::factory()->teacher()->create();
    $this->student = User::factory()->student()->create(['name' => 'سارة']);
    TeacherStudent::create(['teacher_id' => $this->teacher->id, 'student_id' => $this->student->id]);

    $this->submission = StepSubmission::create([
        'step_id'    => $this->reflection->id,
        'student_id' => $this->student->id,
        'status'     => 'submitted',
    ]);
});

/** Rows of a given notification type in a user's real inbox. */
function adnRows(User $user, string $type)
{
    return DB::table('notifications')
        ->where('notifiable_id', $user->id)
        ->where('notifiable_type', User::class)
        ->where('data->type', $type)
        ->get();
}

test('approving a step that leaves the student on attendance nudges the facilitator once', function () {
    $this->actingAs($this->teacher, 'sanctum');

    $this->postJson("/api/v1/teacher/journey/submissions/{$this->submission->id}/approve")->assertOk();

    $rows = adnRows($this->teacher, 'attendance_due');
    expect($rows)->toHaveCount(1);

    $data = json_decode($rows->first()->data, true);
    expect($data['student_id'])->toBe($this->student->id);
    expect($data['step_id'])->toBe($this->attendance->id);
    expect($data['link'])->toBe('/teacher/journey/steps/'.$this->attendance->id.'/attendance');
    expect($data['description'])->toContain('سارة');
    expect($data['description'])->toContain('اللقاء التعريفي');
});

test('a second approval for the same student and step does not nudge again', function () {
    $this->actingAs($this->teacher, 'sanctum');

    $this->postJson("/api/v1/teacher/journey/submissions/{$this->submission->id}/approve")->assertOk();
    $this->postJson("/api/v1/teacher/journey/submissions/{$this->submission->id}/approve")->assertOk();

    expect(adnRows($this->teacher, 'attendance_due'))->toHaveCount(1);
});

test('an approval that leaves the student on a step they can act on nudges nobody', function () {
    // Swap the waiting step for one the student clears themselves.
    $this->attendance->update(['type' => 'reflection']);

    $this->actingAs($this->teacher, 'sanctum')
        ->postJson("/api/v1/teacher/journey/submissions/{$this->submission->id}/approve")
        ->assertOk();

    expect(adnRows($this->teacher, 'attendance_due'))->toHaveCount(0);
    // The student is still told their own step was approved.
    expect(adnRows($this->student, 'activity'))->toHaveCount(1);
});
