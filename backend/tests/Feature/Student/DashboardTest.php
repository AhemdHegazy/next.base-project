<?php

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
 * A student on the active journey with one scored activity approved at 80/100 and
 * an assigned teacher. Returns [$student, $teacher, $step].
 */
function dashboardContext(): array
{
    $journey = Journey::create([
        'title_ar' => 'رحلة', 'title_en' => 'J', 'is_active' => true,
        'passport_threshold' => 50, 'badge_threshold' => 80,
    ]);
    $phase = JourneyPhase::create([
        'journey_id' => $journey->id, 'title_ar' => 'مرحلة 1', 'title_en' => 'P1', 'order' => 1,
    ]);
    $station = JourneyStation::create([
        'phase_id' => $phase->id, 'title_ar' => 'محطة 1', 'title_en' => 'S1', 'order' => 1,
    ]);
    $step = Activity::create([
        'journey_id' => $journey->id, 'station_id' => $station->id,
        'title_ar' => 'نشاط الإنجاز', 'title_en' => 'Achievement step', 'type' => 'step',
        'is_active' => true, 'is_primary' => true,
        'grade_upper' => 100, 'grade_lower' => 50, 'order' => 1,
    ]);

    $teacher = User::factory()->teacher()->create(['name' => 'أ. خالد']);
    $student = User::factory()->student()->create(['name' => 'سارة']);
    TeacherStudent::create(['teacher_id' => $teacher->id, 'student_id' => $student->id]);

    StepSubmission::create([
        'step_id' => $step->id, 'student_id' => $student->id,
        'status' => 'approved', 'grade_awarded' => 80, 'approved_at' => now(),
        'teacher_note_ar' => 'أحسنت',
    ]);

    return [$student, $teacher, $step];
}

test('dashboard aggregates counts, percentage, teacher, log and timeline', function () {
    [$student, $teacher, $step] = dashboardContext();

    $res = $this->actingAs($student, 'sanctum')
        ->getJson('/api/v1/student/dashboard')
        ->assertOk();

    $res->assertJsonPath('data.counts.total', 1)
        ->assertJsonPath('data.counts.finished', 1)
        ->assertJsonPath('data.points.earned', 80)
        ->assertJsonPath('data.points.total', 100)
        ->assertJsonPath('data.points.percentage', 80)
        ->assertJsonPath('data.teacher.name', $teacher->name);

    // Activity log — the approved graded step.
    expect($res->json('data.activity_log'))->toHaveCount(1);
    $res->assertJsonPath('data.activity_log.0.step_id', $step->id)
        ->assertJsonPath('data.activity_log.0.grade_awarded', 80)
        ->assertJsonPath('data.activity_log.0.grade_upper', 100)
        ->assertJsonPath('data.activity_log.0.teacher_note_ar', 'أحسنت');
    expect($res->json('data.activity_log.0.approved_at'))->not->toBeNull();

    // Timeline — one day, cumulative 80.
    expect($res->json('data.timeline'))->toHaveCount(1);
    $res->assertJsonPath('data.timeline.0.points', 80)
        ->assertJsonPath('data.timeline.0.date', now()->format('Y-m-d'));
});

test('dashboard timeline accumulates across days', function () {
    [$student, , $step] = dashboardContext();

    // A second approval a day later → cumulative should step 80 → 100.
    $journey = Journey::where('is_active', true)->first();
    $step2 = Activity::create([
        'journey_id' => $journey->id, 'station_id' => $step->station_id,
        'title_ar' => 'نشاط ثانٍ', 'title_en' => 'Second', 'type' => 'step',
        'is_active' => true, 'grade_upper' => 100, 'grade_lower' => 0, 'order' => 2,
    ]);
    StepSubmission::create([
        'step_id' => $step2->id, 'student_id' => $student->id,
        'status' => 'approved', 'grade_awarded' => 20, 'approved_at' => now()->addDay(),
    ]);

    $res = $this->actingAs($student, 'sanctum')
        ->getJson('/api/v1/student/dashboard')
        ->assertOk();

    expect($res->json('data.timeline'))->toHaveCount(2);
    $res->assertJsonPath('data.timeline.0.points', 80)   // day 1
        ->assertJsonPath('data.timeline.1.points', 100); // day 2, cumulative
});

test('a new student with no approvals gets empty log and timeline', function () {
    dashboardContext();                              // seeds the journey + activity
    $fresh = User::factory()->student()->create();   // no submissions, no teacher

    $res = $this->actingAs($fresh, 'sanctum')
        ->getJson('/api/v1/student/dashboard')
        ->assertOk();

    $res->assertJsonPath('data.points.earned', 0)
        ->assertJsonPath('data.points.percentage', 0)
        ->assertJsonPath('data.teacher', null);
    expect($res->json('data.activity_log'))->toHaveCount(0);
    expect($res->json('data.timeline'))->toHaveCount(0);
});

test('a non-student cannot access the dashboard', function () {
    [, $teacher] = dashboardContext();

    $this->actingAs($teacher, 'sanctum')
        ->getJson('/api/v1/student/dashboard')
        ->assertForbidden();
});
