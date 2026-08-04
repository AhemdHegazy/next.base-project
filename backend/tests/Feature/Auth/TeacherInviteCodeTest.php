<?php

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

test('a newly created teacher gets an invite code automatically', function () {
    $teacher = User::factory()->teacher()->create();

    expect($teacher->invite_code)->toBeString()
        ->and(strlen($teacher->invite_code))->toBe(10);
});

test('a student does not get an invite code', function () {
    $student = User::factory()->student()->create();

    expect($student->invite_code)->toBeNull();
});

test('promoting a user to teacher generates a code', function () {
    $user = User::factory()->student()->create();
    expect($user->invite_code)->toBeNull();

    $user->update(['role' => 'teacher']);

    expect($user->fresh()->invite_code)->toBeString();
});

test('an existing code is never overwritten on save', function () {
    $teacher = User::factory()->teacher()->create();
    $original = $teacher->invite_code;

    $teacher->update(['name' => 'اسم جديد']);

    expect($teacher->fresh()->invite_code)->toBe($original);
});

test('invite codes are unique across teachers', function () {
    $codes = User::factory()->teacher()->count(25)->create()
        ->pluck('invite_code');

    expect($codes->unique())->toHaveCount(25);
});

test('codes avoid visually ambiguous characters', function () {
    $teacher = User::factory()->teacher()->create();

    expect($teacher->invite_code)->not->toMatch('/[0O1lI]/');
});

test('teacher capacity is fifty', function () {
    expect(User::MAX_STUDENTS)->toBe(50);
});
