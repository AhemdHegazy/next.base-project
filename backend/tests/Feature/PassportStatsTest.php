<?php

use App\Domain\Passport\Services\PassportStats;
use App\Models\Category;
use App\Models\Department;
use App\Models\Journey;
use App\Models\PassportRecord;
use App\Models\School;
use App\Models\TeacherStudent;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

/**
 * Two skill domains and four passport holders:
 *   - s1: domain A, badge, in the manager's department, assigned to the teacher
 *   - s2: domain A, no badge, in the department, assigned to the teacher
 *   - s3: domain B, badge, in the department, NOT assigned to the teacher
 *   - s4: domain A, badge, OUTSIDE the department, unassigned (scope leak canary)
 *
 * Admin sees all four; the manager sees s1..s3; the teacher sees s1..s2.
 */
beforeEach(function () {
    Journey::create(['title_ar' => 'رحلة', 'title_en' => 'J', 'is_active' => true]);

    $this->catA = Category::create(['name_ar' => 'المهارات الرقمية', 'name_en' => 'Digital', 'color' => '#3b82f6', 'weight' => 1, 'order' => 1]);
    $this->catB = Category::create(['name_ar' => 'المهارات الذهنية', 'name_en' => 'Cognitive', 'color' => '#ef4444', 'weight' => 1, 'order' => 2]);

    $this->department = Department::factory()->create();
    $this->school     = School::factory()->create(['department_id' => $this->department->id]);

    $this->manager = User::factory()->manager()->create(['department_id' => $this->department->id]);
    $this->teacher = User::factory()->teacher()->create();

    $makeStudent = fn (string $name, ?School $school) => User::factory()->student()->create([
        'name'          => $name,
        'school_id'     => $school?->id,
        'department_id' => $school?->department_id,
    ]);

    $this->s1 = $makeStudent('طالب ١', $this->school);
    $this->s2 = $makeStudent('طالب ٢', $this->school);
    $this->s3 = $makeStudent('طالب ٣', $this->school);
    $this->s4 = $makeStudent('طالب خارج القسم', null);

    foreach ([$this->s1, $this->s2] as $s) {
        TeacherStudent::create(['teacher_id' => $this->teacher->id, 'student_id' => $s->id, 'assigned_at' => now()]);
    }

    $passport = fn (User $s, Category $c, bool $badge, ?string $pdf = null, ?string $badgePath = null) => PassportRecord::create([
        'student_id'       => $s->id,
        'category_id'      => $c->id,
        'total_score'      => 80,
        'score_percentage' => 80,
        'has_badge'        => $badge,
        'issued_at'        => now(),
        'fields_json'      => [],
        'pdf_path'         => $pdf,
        'badge_path'       => $badgePath,
    ]);

    $passport($this->s1, $this->catA, true, 'passports/pdf/s1.pdf', 'badges/s1.png');
    $passport($this->s2, $this->catA, false);
    $passport($this->s3, $this->catB, true);
    $passport($this->s4, $this->catA, true);
});

// ─── Service ──────────────────────────────────────────────────────────────────

test('byCategory counts passports and badges per domain plus totals', function () {
    $ids = collect([$this->s1->id, $this->s2->id, $this->s3->id]);

    $stats = app(PassportStats::class)->byCategory($ids);

    expect($stats['totals'])->toBe(['passports_total' => 3, 'badges_total' => 2]);

    $byId = collect($stats['categories'])->keyBy('category_id');
    expect($byId[$this->catA->id]['passports_count'])->toBe(2)
        ->and($byId[$this->catA->id]['badges_count'])->toBe(1)
        ->and($byId[$this->catA->id]['color'])->toBe('#3b82f6')
        ->and($byId[$this->catB->id]['passports_count'])->toBe(1)
        ->and($byId[$this->catB->id]['badges_count'])->toBe(1);
});

test('byCategory drops domains with no passports and is empty for no students', function () {
    // Only domain-A holders → domain B never appears.
    $stats = app(PassportStats::class)->byCategory(collect([$this->s1->id, $this->s2->id]));
    expect(collect($stats['categories'])->pluck('category_id')->all())->toBe([$this->catA->id]);

    $empty = app(PassportStats::class)->byCategory(collect());
    expect($empty)->toBe(['totals' => ['passports_total' => 0, 'badges_total' => 0], 'categories' => []]);
});

// ─── Admin ────────────────────────────────────────────────────────────────────

test('admin overview carries passport_stats across every student', function () {
    $this->actingAs(User::factory()->admin()->create(), 'sanctum');

    $res = $this->getJson('/api/v1/admin/journey/overview')->assertOk();

    $res->assertJsonPath('data.passport_stats.totals.passports_total', 4)
        ->assertJsonPath('data.passport_stats.totals.badges_total', 3);

    $byId = collect($res->json('data.passport_stats.categories'))->keyBy('category_id');
    expect($byId[$this->catA->id]['passports_count'])->toBe(3)   // s1, s2, s4
        ->and($byId[$this->catA->id]['badges_count'])->toBe(2)   // s1, s4
        ->and($byId[$this->catB->id]['passports_count'])->toBe(1);
});

test('admin students filter=badge rows expose pdf_url and badge_url', function () {
    $this->actingAs(User::factory()->admin()->create(), 'sanctum');

    $res = $this->getJson('/api/v1/admin/journey/students?scope=all&filter=badge')->assertOk();

    $row = collect($res->json('data.data'))->firstWhere('id', $this->s1->id);
    expect($row)->not->toBeNull()
        ->and($row['pdf_url'])->toContain('passports/pdf/s1.pdf')
        ->and($row['badge_url'])->toContain('badges/s1.png');
});

// ─── Manager (coordinator) scope ───────────────────────────────────────────────

test('manager overview passport_stats counts only the department students', function () {
    $this->actingAs($this->manager, 'sanctum');

    $res = $this->getJson('/api/v1/manager/journey/overview')->assertOk();

    // s4 is outside the department and must not leak in.
    $res->assertJsonPath('data.passport_stats.totals.passports_total', 3)
        ->assertJsonPath('data.passport_stats.totals.badges_total', 2);

    $byId = collect($res->json('data.passport_stats.categories'))->keyBy('category_id');
    expect($byId[$this->catA->id]['passports_count'])->toBe(2)   // s1, s2 (not s4)
        ->and($byId[$this->catB->id]['passports_count'])->toBe(1);
});

// ─── Teacher (facilitator) scope ───────────────────────────────────────────────

test('teacher dashboard passport_stats counts only assigned students', function () {
    $this->actingAs($this->teacher, 'sanctum');

    $res = $this->getJson('/api/v1/teacher/journey')->assertOk();

    // Only s1 + s2 (both domain A); s3 and s4 excluded.
    $res->assertJsonPath('data.passport_stats.totals.passports_total', 2)
        ->assertJsonPath('data.passport_stats.totals.badges_total', 1);

    expect(collect($res->json('data.passport_stats.categories'))->pluck('category_id')->all())
        ->toBe([$this->catA->id]);
});
