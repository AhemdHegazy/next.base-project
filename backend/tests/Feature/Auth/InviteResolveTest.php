<?php

use App\Models\Area;
use App\Models\Department;
use App\Models\School;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->area   = Area::factory()->create();
    $this->dept   = Department::factory()->create(['area_id' => $this->area->id]);
    $this->school = School::factory()->create([
        'area_id'       => $this->area->id,
        'department_id' => $this->dept->id,
    ]);

    $this->teacher = User::factory()->teacher()->create([
        'area_id'       => $this->area->id,
        'department_id' => $this->dept->id,
        'school_id'     => $this->school->id,
    ]);
});

test('a valid code resolves to the teacher and their school', function () {
    $this->getJson("/api/v1/public/invite/{$this->teacher->invite_code}")
        ->assertOk()
        ->assertJsonPath('data.teacher.name', $this->teacher->name)
        ->assertJsonPath('data.school', $this->school->name_ar)
        ->assertJsonPath('data.seats_left', User::MAX_STUDENTS);
});

test('an unknown code returns 404', function () {
    $this->getJson('/api/v1/public/invite/ZZZZZZZZZZ')
        ->assertStatus(404)
        ->assertJsonPath('error.code', 'INVITE_NOT_FOUND');
});

test('a deactivated teacher returns 403', function () {
    $this->teacher->update(['is_active' => false]);

    $this->getJson("/api/v1/public/invite/{$this->teacher->invite_code}")
        ->assertStatus(403)
        ->assertJsonPath('error.code', 'INVITE_INACTIVE');
});

test('a full teacher returns 409', function () {
    attachStudents($this->teacher, User::MAX_STUDENTS);

    $this->getJson("/api/v1/public/invite/{$this->teacher->invite_code}")
        ->assertStatus(409)
        ->assertJsonPath('error.code', 'INVITE_FULL');
});

test('seats_left counts down as the roster fills', function () {
    attachStudents($this->teacher, 3);

    $this->getJson("/api/v1/public/invite/{$this->teacher->invite_code}")
        ->assertOk()
        ->assertJsonPath('data.seats_left', User::MAX_STUDENTS - 3);
});

test('a student role code cannot resolve', function () {
    // Only teachers get codes, but guard the query anyway.
    $student = User::factory()->student()->create(['invite_code' => 'AAAAAAAAAA']);

    $this->getJson("/api/v1/public/invite/{$student->invite_code}")
        ->assertStatus(404);
});
