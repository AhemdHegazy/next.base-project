<?php

use App\Models\PassportRecord;
use App\Models\TeacherStudent;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

/**
 * passport_records has three NOT NULL / no-default columns the feature spec never
 * mentions (score_percentage, issued_at, fields_json) and there is no factory, so
 * every record here is built explicitly. `uuid` auto-fills via the model's boot().
 */
function psxPassportFor(User $student, bool $hasBadge = true): PassportRecord
{
    return PassportRecord::create([
        'student_id'       => $student->id,
        'score_percentage' => 87.5,
        'total_score'      => 87,
        'has_badge'        => $hasBadge,
        'badge_path'       => 'badges/badge.png',
        'pdf_path'         => 'passports/passport.pdf',
        'issued_at'        => now(),
        'fields_json'      => ['student_name' => $student->name],
    ]);
}

beforeEach(function () {
    $this->admin = User::factory()->admin()->create();
});

// ─── Admin users list ─────────────────────────────────────────────────────────

test('admin students list exposes the passport summary', function () {
    $student  = User::factory()->student()->create();
    $passport = psxPassportFor($student);

    $this->actingAs($this->admin, 'sanctum');

    // NOTE the api/v1 prefix (bootstrap/app.php `apiPrefix`); a bare /api/... 404s.
    $res = $this->getJson('/api/v1/admin/users?role=student')->assertOk();

    $row = collect($res->json('data.data'))->firstWhere('id', $student->id);

    expect($row)->not->toBeNull()
        ->and($row['passport']['has_passport'])->toBeTrue()
        ->and($row['passport']['has_badge'])->toBeTrue()
        ->and($row['passport']['total_score'])->toBe(87)
        ->and($row['passport']['passport_uuid'])->toBe($passport->uuid)
        ->and($row['passport']['passport_url'])->toContain($passport->uuid)
        ->and($row['passport']['badge_url'])->toContain('badges/badge.png')
        ->and($row['passport']['pdf_url'])->toContain('passports/passport.pdf');
});

test('a student without a passport record yields a null passport', function () {
    $student = User::factory()->student()->create();

    $this->actingAs($this->admin, 'sanctum');

    $row = collect($this->getJson('/api/v1/admin/users?role=student')->assertOk()->json('data.data'))
        ->firstWhere('id', $student->id);

    expect($row)->not->toBeNull()
        ->and($row)->toHaveKey('passport')
        ->and($row['passport'])->toBeNull();
});

test('passport_url points at the SPA origin, not the API origin', function () {
    config(['app.frontend_url' => 'https://app.example.test']);

    $student  = User::factory()->student()->create();
    $passport = psxPassportFor($student);

    $this->actingAs($this->admin, 'sanctum');

    $row = collect($this->getJson('/api/v1/admin/users?role=student')->assertOk()->json('data.data'))
        ->firstWhere('id', $student->id);

    expect($row['passport']['passport_url'])->toBe("https://app.example.test/passport/{$passport->uuid}");
});

test('the passport summary stays off role lists that cannot own one', function () {
    User::factory()->teacher()->create();

    $this->actingAs($this->admin, 'sanctum');

    $rows = $this->getJson('/api/v1/admin/users?role=teacher')->assertOk()->json('data.data');

    // whenLoaded drops the key entirely when passportRecord was never eager-loaded.
    expect($rows)->not->toBeEmpty()
        ->and($rows[0])->not->toHaveKey('passport');
});

test('admin user show exposes the passport summary', function () {
    $student = User::factory()->student()->create();
    psxPassportFor($student, hasBadge: false);

    $this->actingAs($this->admin, 'sanctum');

    $res = $this->getJson("/api/v1/admin/users/{$student->id}")->assertOk();

    expect($res->json('data.passport.has_passport'))->toBeTrue()
        ->and($res->json('data.passport.has_badge'))->toBeFalse();
});

// ─── Teacher list ─────────────────────────────────────────────────────────────

test('teacher students list exposes the passport summary and paginated meta', function () {
    $teacher = User::factory()->teacher()->create();
    $student = User::factory()->student()->create();
    TeacherStudent::create([
        'teacher_id'  => $teacher->id,
        'student_id'  => $student->id,
        'assigned_at' => now(),
    ]);
    psxPassportFor($student);

    $this->actingAs($teacher, 'sanctum');

    $res = $this->getJson('/api/v1/teacher/students')->assertOk();

    expect($res->json('data.data.0.passport.has_passport'))->toBeTrue()
        ->and($res->json('data.data.0.passport.has_badge'))->toBeTrue()
        // The raw paginator this endpoint used to return had no `meta` key at all,
        // which is what the students page reads. paginatedResponse restores it.
        ->and($res->json('data.meta.total'))->toBe(1);
});

// ─── Teacher journey detail ───────────────────────────────────────────────────

/**
 * The teacher journey detail never carried a passport key, unlike its admin twin.
 * StudentJourneyProgress::build() degrades to an empty payload when no journey is
 * active, so this needs no journey fixture.
 */
test('teacher journey student detail exposes the passport summary', function () {
    $teacher = User::factory()->teacher()->create();
    $student = User::factory()->student()->create();
    TeacherStudent::create([
        'teacher_id'  => $teacher->id,
        'student_id'  => $student->id,
        'assigned_at' => now(),
    ]);
    psxPassportFor($student);

    $this->actingAs($teacher, 'sanctum');

    $res = $this->getJson("/api/v1/teacher/journey/students/{$student->id}")->assertOk();

    expect($res->json('data.passport.has_passport'))->toBeTrue()
        ->and($res->json('data.passport.has_badge'))->toBeTrue()
        // The progress payload must survive the array_merge.
        ->and($res->json('data.student.id'))->toBe($student->id);
});

test('teacher journey student detail yields a null passport when none was issued', function () {
    $teacher = User::factory()->teacher()->create();
    $student = User::factory()->student()->create();
    TeacherStudent::create([
        'teacher_id'  => $teacher->id,
        'student_id'  => $student->id,
        'assigned_at' => now(),
    ]);

    $this->actingAs($teacher, 'sanctum');

    $res = $this->getJson("/api/v1/teacher/journey/students/{$student->id}")->assertOk();

    expect($res->json('data'))->toHaveKey('passport')
        ->and($res->json('data.passport'))->toBeNull();
});
