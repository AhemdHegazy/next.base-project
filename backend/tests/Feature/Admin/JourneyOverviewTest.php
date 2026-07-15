<?php

use App\Models\Activity;
use App\Models\Area;
use App\Models\Department;
use App\Models\Journey;
use App\Models\JourneyPhase;
use App\Models\JourneyStation;
use App\Models\PassportRecord;
use App\Models\School;
use App\Models\StepSubmission;
use App\Models\TeacherStudent;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

/**
 * One active journey with two graded phase-2 steps (60 + 40 points) and four
 * students, each at a different point on the journey:
 *   - completed : both steps approved, passport + badge
 *   - passport  : one step approved, passport without a badge
 *   - pending   : one step submitted, nothing earned
 *   - other     : in another area/department, no submissions
 */
beforeEach(function () {
    $this->admin = User::factory()->admin()->create();
    $this->actingAs($this->admin, 'sanctum');

    $this->journey = Journey::create([
        'title_ar'           => 'رحلة المؤثر المهاري',
        'title_en'           => 'Journey',
        'is_active'          => true,
        'passport_threshold' => 50,
        'badge_threshold'    => 90,
    ]);

    $phase = JourneyPhase::create([
        'journey_id' => $this->journey->id,
        'title_ar'   => 'المرحلة الثانية',
        'title_en'   => 'Phase 2',
        'order'      => 1,
    ]);
    $station = JourneyStation::create([
        'phase_id' => $phase->id,
        'title_ar' => 'محطة 1',
        'title_en' => 'Station 1',
        'order'    => 1,
    ]);

    $makeStep = fn (string $title, int $upper, int $order) => Activity::create([
        'journey_id'  => $this->journey->id,
        'phase_id'    => $phase->id,
        'station_id'  => $station->id,
        'title_ar'    => $title,
        'title_en'    => $title,
        'type'        => 'reflection',
        'is_active'   => true,
        'is_primary'  => true,
        'grade_upper' => $upper,
        'grade_lower' => (int) ($upper / 2),
        'order'       => $order,
    ]);

    $this->stepA = $makeStep('خطوة أ', 60, 1);
    $this->stepB = $makeStep('خطوة ب', 40, 2);

    // Ungraded step — must not count towards steps_count / total_possible.
    Activity::create([
        'journey_id'  => $this->journey->id,
        'phase_id'    => $phase->id,
        'station_id'  => $station->id,
        'title_ar'    => 'خطوة بلا درجة',
        'title_en'    => 'Ungraded',
        'type'        => 'knowledge_map',
        'is_active'   => true,
        'grade_upper' => 0,
        'order'       => 3,
    ]);

    $this->area      = Area::factory()->create(['name_ar' => 'الرياض']);
    $this->otherArea = Area::factory()->create(['name_ar' => 'جدة']);

    $this->department = Department::factory()->create();
    $this->school     = School::factory()->create(['department_id' => $this->department->id]);

    $this->manager = User::factory()->manager()->create(['department_id' => $this->department->id]);
    $this->teacher = User::factory()->teacher()->create();

    $makeStudent = fn (string $name, Area $area, ?School $school) => User::factory()->student()->create([
        'name'          => $name,
        'area_id'       => $area->id,
        'school_id'     => $school?->id,
        'department_id' => $school?->department_id,
    ]);

    $this->completed = $makeStudent('طالب مكتمل', $this->area, $this->school);
    $this->passport  = $makeStudent('طالب جواز', $this->area, $this->school);
    $this->pending   = $makeStudent('طالب انتظار', $this->area, $this->school);
    $this->other     = $makeStudent('طالب آخر', $this->otherArea, null);

    foreach ([$this->completed, $this->passport, $this->pending] as $student) {
        TeacherStudent::create([
            'teacher_id'  => $this->teacher->id,
            'student_id'  => $student->id,
            'assigned_at' => now(),
        ]);
    }

    $approve = fn (User $student, Activity $step, int $grade) => StepSubmission::create([
        'step_id'       => $step->id,
        'student_id'    => $student->id,
        'status'        => 'approved',
        'grade_awarded' => $grade,
        'approved_at'   => now(),
    ]);

    $approve($this->completed, $this->stepA, 60);
    $approve($this->completed, $this->stepB, 40);
    $approve($this->passport, $this->stepA, 60);

    StepSubmission::create([
        'step_id'    => $this->stepA->id,
        'student_id' => $this->pending->id,
        'status'     => 'submitted',
    ]);

    PassportRecord::create([
        'student_id'       => $this->completed->id,
        'total_score'      => 100,
        'score_percentage' => 100,
        'has_badge'        => true,
        'issued_at'        => now(),
        'fields_json'      => [],
    ]);
    PassportRecord::create([
        'student_id'       => $this->passport->id,
        'total_score'      => 60,
        'score_percentage' => 60,
        'has_badge'        => false,
        'issued_at'        => now(),
        'fields_json'      => [],
    ]);
});

// ─── Overview ─────────────────────────────────────────────────────────────────

test('overview returns the four counters and all three breakdowns', function () {
    $res = $this->getJson('/api/v1/admin/journey/overview')
        ->assertOk()
        ->assertJsonStructure([
            'success',
            'data' => [
                'journey'  => ['id', 'title_ar'],
                'summary'  => [
                    'total_students', 'completed_journeys', 'passports_issued', 'badges_issued',
                    'total_approved', 'total_pending', 'overall_pct',
                ],
                'areas'    => [['id', 'name_ar', 'students_count', 'completed_count', 'passports_count', 'badges_count']],
                'managers' => [['id', 'name', 'students_count', 'completed_count', 'passports_count', 'badges_count']],
                'teachers' => [['id', 'name', 'students_count', 'completed_count', 'passports_count', 'badges_count']],
            ],
        ]);

    $res->assertJsonPath('data.summary.total_students', 4)
        ->assertJsonPath('data.summary.completed_journeys', 1)   // only the all-steps-approved student
        ->assertJsonPath('data.summary.passports_issued', 2)
        ->assertJsonPath('data.summary.badges_issued', 1)        // only has_badge = true
        ->assertJsonPath('data.summary.total_approved', 3)
        ->assertJsonPath('data.summary.total_pending', 1);
});

test('overview keeps the response fields the existing page already renders', function () {
    $this->getJson('/api/v1/admin/journey/overview')
        ->assertOk()
        ->assertJsonStructure([
            'data' => [
                'summary' => ['total_approved', 'total_pending', 'overall_pct'],
                'areas'   => [['approved_count', 'pending_count', 'steps_count', 'percentage']],
                'teachers' => [['approved_count', 'pending_count', 'steps_count', 'percentage']],
            ],
        ])
        ->assertJsonPath('data.areas.0.steps_count', 2);  // the ungraded step is excluded
});

test('overview area rows count only that area students', function () {
    $res = $this->getJson('/api/v1/admin/journey/overview')->assertOk();

    $areas = collect($res->json('data.areas'))->keyBy('id');

    expect($areas[$this->area->id]['students_count'])->toBe(3)
        ->and($areas[$this->area->id]['completed_count'])->toBe(1)
        ->and($areas[$this->area->id]['passports_count'])->toBe(2)
        ->and($areas[$this->area->id]['badges_count'])->toBe(1)
        ->and($areas[$this->otherArea->id]['students_count'])->toBe(1)
        ->and($areas[$this->otherArea->id]['passports_count'])->toBe(0);
});

test('overview manager rows are scoped to the manager department', function () {
    $res = $this->getJson('/api/v1/admin/journey/overview')->assertOk();

    $manager = collect($res->json('data.managers'))->firstWhere('id', $this->manager->id);

    expect($manager)->not->toBeNull()
        ->and($manager['students_count'])->toBe(3)   // the student with no department is excluded
        ->and($manager['completed_count'])->toBe(1)
        ->and($manager['badges_count'])->toBe(1);
});

test('overview teacher rows are scoped to the teacher assigned students', function () {
    $res = $this->getJson('/api/v1/admin/journey/overview')->assertOk();

    $teacher = collect($res->json('data.teachers'))->firstWhere('id', $this->teacher->id);

    expect($teacher)->not->toBeNull()
        ->and($teacher['students_count'])->toBe(3)
        ->and($teacher['completed_count'])->toBe(1)
        ->and($teacher['passports_count'])->toBe(2);
});

// ─── Students list — counter filters ──────────────────────────────────────────

test('students filter=passport returns only passport holders', function () {
    $res = $this->getJson('/api/v1/admin/journey/students?scope=all&filter=passport')->assertOk();

    expect(collect($res->json('data.data'))->pluck('id')->sort()->values()->all())
        ->toBe(collect([$this->completed->id, $this->passport->id])->sort()->values()->all());
});

test('students filter=badge returns only badge holders', function () {
    $this->getJson('/api/v1/admin/journey/students?scope=all&filter=badge')
        ->assertOk()
        ->assertJsonCount(1, 'data.data')
        ->assertJsonPath('data.data.0.id', $this->completed->id)
        ->assertJsonPath('data.data.0.has_badge', true);
});

test('students filter=completed returns only fully approved students', function () {
    $this->getJson('/api/v1/admin/journey/students?scope=all&filter=completed')
        ->assertOk()
        ->assertJsonCount(1, 'data.data')
        ->assertJsonPath('data.data.0.id', $this->completed->id)
        ->assertJsonPath('data.data.0.completed', true);
});

test('students scope=all returns every active student with their summary', function () {
    $res = $this->getJson('/api/v1/admin/journey/students?scope=all&filter=all')
        ->assertOk()
        ->assertJsonPath('data.meta.total', 4)
        ->assertJsonStructure([
            'data' => [
                'data' => [['id', 'name', 'school', 'teacher_name', 'earned', 'total_possible', 'percentage', 'completed', 'has_passport', 'has_badge']],
                'meta' => ['current_page', 'per_page', 'total', 'last_page'],
            ],
        ]);

    $row = collect($res->json('data.data'))->firstWhere('id', $this->completed->id);

    expect($row['earned'])->toBe(100)
        ->and($row['total_possible'])->toBe(100)
        ->and($row['percentage'])->toEqual(100)
        ->and($row['teacher_name'])->toBe($this->teacher->name);
});

// ─── Students list — scopes ───────────────────────────────────────────────────

test('students scope=area returns only that area students', function () {
    $res = $this->getJson("/api/v1/admin/journey/students?scope=area&scope_id={$this->otherArea->id}")
        ->assertOk()
        ->assertJsonCount(1, 'data.data');

    expect($res->json('data.data.0.id'))->toBe($this->other->id);
});

test('students scope=manager returns only that department students', function () {
    $res = $this->getJson("/api/v1/admin/journey/students?scope=manager&scope_id={$this->manager->id}")
        ->assertOk()
        ->assertJsonPath('data.meta.total', 3);

    expect(collect($res->json('data.data'))->pluck('id'))->not->toContain($this->other->id);
});

test('students scope=teacher returns only that teacher students', function () {
    $res = $this->getJson("/api/v1/admin/journey/students?scope=teacher&scope_id={$this->teacher->id}")
        ->assertOk()
        ->assertJsonPath('data.meta.total', 3);

    expect(collect($res->json('data.data'))->pluck('id'))->not->toContain($this->other->id);
});

test('students search matches on name', function () {
    $this->getJson('/api/v1/admin/journey/students?scope=all&search=مكتمل')
        ->assertOk()
        ->assertJsonCount(1, 'data.data')
        ->assertJsonPath('data.data.0.id', $this->completed->id);
});

// ─── Student detail ───────────────────────────────────────────────────────────

test('student detail returns the journey progress and passport status', function () {
    $res = $this->getJson("/api/v1/admin/journey/students/{$this->completed->id}")
        ->assertOk()
        ->assertJsonStructure([
            'data' => [
                'student' => ['id', 'name'],
                'journey' => ['id', 'title_ar'],
                'phases'  => [['id', 'title_ar', 'stations' => [['id', 'title_ar', 'steps']], 'activities']],
                'earned',
                'total_points',
                'passport' => ['has_passport', 'has_badge', 'total_score', 'pdf_url', 'badge_url'],
            ],
        ])
        ->assertJsonPath('data.student.id', $this->completed->id)
        ->assertJsonPath('data.earned', 100)
        ->assertJsonPath('data.passport.has_passport', true)
        ->assertJsonPath('data.passport.has_badge', true);

    $steps = collect($res->json('data.phases.0.stations.0.steps'));

    expect($steps)->toHaveCount(3)
        ->and($steps->firstWhere('id', $this->stepA->id)['submission']['status'])->toBe('approved')
        ->and($steps->firstWhere('id', $this->stepA->id)['submission']['grade_awarded'])->toBe(60);
});

test('student detail reports no passport for a student without one', function () {
    $this->getJson("/api/v1/admin/journey/students/{$this->pending->id}")
        ->assertOk()
        ->assertJsonPath('data.earned', 0)
        ->assertJsonPath('data.passport.has_passport', false)
        ->assertJsonPath('data.passport.has_badge', false);
});

test('student detail 404s for a non-student user', function () {
    $this->getJson("/api/v1/admin/journey/students/{$this->teacher->id}")->assertNotFound();
});

// ─── Authorization ────────────────────────────────────────────────────────────

test('non-admin cannot reach the journey overview routes', function () {
    $this->actingAs(User::factory()->teacher()->create(), 'sanctum');

    $this->getJson('/api/v1/admin/journey/overview')->assertForbidden();
    $this->getJson('/api/v1/admin/journey/students')->assertForbidden();
    $this->getJson("/api/v1/admin/journey/students/{$this->completed->id}")->assertForbidden();
});
