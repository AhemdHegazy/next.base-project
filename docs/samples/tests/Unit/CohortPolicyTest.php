<?php

declare(strict_types=1);

use App\Models\Cohort;
use App\Models\EducationDepartment;
use App\Models\User;
use App\Policies\CohortPolicy;

/**
 * Policy tests must cover both positive AND negative paths
 * (i.e. "wrong department cannot see this cohort"). This is
 * the defence-in-depth pair to ADR 006 — single-DB tenancy.
 */

$policy = fn() => app(CohortPolicy::class);

it('super_admin can view any cohort', function () use ($policy) {
    $admin  = User::factory()->superAdmin()->create();
    $cohort = Cohort::factory()->create();
    expect($policy()->view($admin, $cohort))->toBeTrue();
});

it('coordinator can view a cohort in their department', function () use ($policy) {
    $dept   = EducationDepartment::factory()->create();
    $coord  = User::factory()->coordinator($dept)->create();
    $cohort = Cohort::factory()->for($dept, 'educationDepartment')->create();
    expect($policy()->view($coord, $cohort))->toBeTrue();
});

it('coordinator CANNOT view a cohort in a different department', function () use ($policy) {
    $deptA  = EducationDepartment::factory()->create();
    $deptB  = EducationDepartment::factory()->create();
    $coord  = User::factory()->coordinator($deptA)->create();
    $cohort = Cohort::factory()->for($deptB, 'educationDepartment')->create();
    expect($policy()->view($coord, $cohort))->toBeFalse();
});

it('student enrolled in a cohort can view it; non-enrolled cannot', function () use ($policy) {
    $cohort  = Cohort::factory()->create();
    $student = User::factory()->student()->create();
    expect($policy()->view($student, $cohort))->toBeFalse();

    $student->enrollments()->create(['cohort_id' => $cohort->id, /* ... */]);
    expect($policy()->view($student->fresh(), $cohort))->toBeTrue();
});

it('archived cohorts cannot be updated by a coordinator', function () use ($policy) {
    $dept   = EducationDepartment::factory()->create();
    $coord  = User::factory()->coordinator($dept)->create();
    $cohort = Cohort::factory()->for($dept, 'educationDepartment')->archived()->create();
    expect($policy()->update($coord, $cohort))->toBeFalse();
});

it('only super_admin can delete a draft cohort', function () use ($policy) {
    $dept   = EducationDepartment::factory()->create();
    $coord  = User::factory()->coordinator($dept)->create();
    $admin  = User::factory()->superAdmin()->create();
    $cohort = Cohort::factory()->for($dept, 'educationDepartment')->draft()->create();

    expect($policy()->delete($coord, $cohort))->toBeFalse();
    expect($policy()->delete($admin, $cohort))->toBeTrue();
});
