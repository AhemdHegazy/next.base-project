<?php

use App\Models\Area;
use App\Models\Department;
use App\Models\School;
use App\Models\SiteSetting;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

function staffRegisterPayload(string $role): array
{
    $area = Area::factory()->create();
    $department = Department::factory()->create(['area_id' => $area->id]);
    $school = School::factory()->create(['area_id' => $area->id, 'department_id' => $department->id]);

    return [
        'name'                  => 'Test User',
        'email'                 => fake()->unique()->safeEmail(),
        'password'              => 'password123',
        'password_confirmation' => 'password123',
        'role'                  => $role,
        'area_id'               => $area->id,
        'department_id'         => $department->id,
        'school_id'             => $role === 'teacher' ? $school->id : null,
    ];
}

test('teacher registration stays inactive when auto-approve is off', function () {
    SiteSetting::current()->update(['teacher_registration_auto_approve' => false]);

    $payload = staffRegisterPayload('teacher');

    $this->postJson('/api/v1/auth/register', $payload)
        ->assertCreated()
        ->assertJsonPath('data.pending_approval', true);

    $user = User::where('email', $payload['email'])->first();

    expect($user)->not->toBeNull()
        ->and($user->is_active)->toBeFalse()
        ->and($user->role)->toBe('teacher');
});

test('teacher registration is active when auto-approve is on', function () {
    SiteSetting::current()->update(['teacher_registration_auto_approve' => true]);

    $payload = staffRegisterPayload('teacher');

    $this->postJson('/api/v1/auth/register', $payload)
        ->assertCreated()
        ->assertJsonPath('data.pending_approval', false);

    $user = User::where('email', $payload['email'])->first();

    expect($user->is_active)->toBeTrue();

    $this->postJson('/api/v1/auth/login', [
        'email'    => $payload['email'],
        'password' => $payload['password'],
    ])->assertOk();
});

test('manager registration stays inactive when auto-approve is off', function () {
    SiteSetting::current()->update(['manager_registration_auto_approve' => false]);

    $payload = staffRegisterPayload('manager');
    unset($payload['school_id']);

    $this->postJson('/api/v1/auth/register', $payload)
        ->assertCreated()
        ->assertJsonPath('data.pending_approval', true);

    expect(User::where('email', $payload['email'])->first()->is_active)->toBeFalse();
});

test('manager registration is active when auto-approve is on', function () {
    SiteSetting::current()->update(['manager_registration_auto_approve' => true]);

    $payload = staffRegisterPayload('manager');
    unset($payload['school_id']);

    $this->postJson('/api/v1/auth/register', $payload)
        ->assertCreated()
        ->assertJsonPath('data.pending_approval', false);

    expect(User::where('email', $payload['email'])->first()->is_active)->toBeTrue();
});

test('admin can toggle registration auto-approve settings', function () {
    $admin = User::factory()->admin()->create();

    $this->actingAs($admin, 'sanctum')
        ->putJson('/api/v1/admin/site-settings', [
            'teacher_registration_auto_approve' => true,
            'manager_registration_auto_approve' => true,
        ])
        ->assertOk()
        ->assertJsonPath('data.teacher_registration_auto_approve', true)
        ->assertJsonPath('data.manager_registration_auto_approve', true);

    expect(SiteSetting::current())
        ->teacher_registration_auto_approve->toBeTrue()
        ->manager_registration_auto_approve->toBeTrue();
});

test('public site config exposes registration auto-approve flags', function () {
    SiteSetting::current()->update([
        'teacher_registration_auto_approve' => true,
        'manager_registration_auto_approve' => false,
    ]);

    $registration = $this->getJson('/api/v1/public/site-config')
        ->assertOk()
        ->json('data.registration');

    expect($registration)->toMatchArray([
        'teacher_auto_approve' => true,
        'manager_auto_approve' => false,
    ]);
});
