<?php

use App\Mail\WelcomeAccountMail;
use App\Models\Area;
use App\Models\Department;
use App\Models\School;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;

uses(RefreshDatabase::class);

beforeEach(function () {
    Mail::fake();

    $this->area       = Area::factory()->create();
    $this->department = Department::factory()->create(['area_id' => $this->area->id]);
    $this->school     = School::factory()->create([
        'area_id'       => $this->area->id,
        'department_id' => $this->department->id,
    ]);

    $this->actingAs(User::factory()->admin()->create(), 'sanctum');
});

// ─── Creation ─────────────────────────────────────────────────────────────────

test('creating a user emails them a welcome with the password that was set', function () {
    $this->postJson('/api/v1/admin/users', [
        'name'          => 'Test Teacher',
        'email'         => 'teacher@test.com',
        'password'      => 'password123',
        'role'          => 'teacher',
        'area_id'       => $this->area->id,
        'department_id' => $this->department->id,
        'school_id'     => $this->school->id,
        'address'       => '123 Main St',
    ])->assertCreated();

    Mail::assertSent(
        WelcomeAccountMail::class,
        fn ($mail) => $mail->hasTo('teacher@test.com') && $mail->plainPassword === 'password123'
    );
});

test('account creation still succeeds when the welcome email throws', function () {
    // Constraint 1: mail is best-effort — a broken transport must not undo the account.
    Mail::shouldReceive('to')->andThrow(new RuntimeException('smtp down'));

    $this->postJson('/api/v1/admin/users', [
        'name'     => 'Resilient Manager',
        'email'    => 'resilient@test.com',
        'password' => 'password123',
        'role'     => 'manager',
        'area_id'  => $this->area->id,
    ])->assertCreated();

    $this->assertDatabaseHas('users', ['email' => 'resilient@test.com']);
});

// ─── Resend ───────────────────────────────────────────────────────────────────

test('admin can resend the welcome email to one user without a password', function () {
    $user = User::factory()->teacher()->create(['area_id' => $this->area->id]);

    $this->postJson("/api/v1/admin/users/{$user->id}/send-email")
        ->assertOk()
        ->assertJsonPath('data.sent', true);

    Mail::assertSent(WelcomeAccountMail::class, 1);

    // Constraint 2: resend never carries a plaintext password.
    Mail::assertSent(
        WelcomeAccountMail::class,
        fn ($mail) => $mail->hasTo($user->email) && $mail->plainPassword === null
    );
});

// ─── Bulk ─────────────────────────────────────────────────────────────────────

test('admin can bulk send the welcome email and gets the sent count back', function () {
    $a = User::factory()->student()->create(['area_id' => $this->area->id]);
    $b = User::factory()->student()->create(['area_id' => $this->area->id]);

    $this->postJson('/api/v1/admin/users/send-emails-bulk', ['user_ids' => [$a->id, $b->id]])
        ->assertOk()
        ->assertJsonPath('data.sent', 2);

    Mail::assertSent(WelcomeAccountMail::class, 2);
});

test('bulk send rejects an unknown user id', function () {
    $this->postJson('/api/v1/admin/users/send-emails-bulk', ['user_ids' => [999999]])
        ->assertUnprocessable()
        ->assertJsonValidationErrors('user_ids.0');

    Mail::assertNothingSent();
});

test('bulk send rejects an empty selection', function () {
    $this->postJson('/api/v1/admin/users/send-emails-bulk', ['user_ids' => []])
        ->assertUnprocessable()
        ->assertJsonValidationErrors('user_ids');

    Mail::assertNothingSent();
});

// ─── Rendering ────────────────────────────────────────────────────────────────

test('the welcome mailable renders in both password and no-password modes', function () {
    // Mail::fake() never invokes build(), so assertSent alone would green-light a
    // missing view or a null frontend_url. Render for real.
    $user = User::factory()->student()->create(['area_id' => $this->area->id, 'name' => 'سالم']);

    $withPassword = (new WelcomeAccountMail($user, 'secret123'))->render();
    expect($withPassword)->toContain('secret123')
        ->and($withPassword)->toContain('سالم')
        ->and($withPassword)->toContain('طالب')
        ->and($withPassword)->toContain(rtrim((string) config('app.frontend_url'), '/').'/login')
        ->and($withPassword)->toContain('dir="rtl"');

    $withoutPassword = (new WelcomeAccountMail($user))->render();
    expect($withoutPassword)->toContain('نسيت كلمة المرور')
        ->and($withoutPassword)->not->toContain('secret123');
});

// ─── Authorisation ────────────────────────────────────────────────────────────

test('a non-admin cannot reach any of the email endpoints', function () {
    $target = User::factory()->student()->create(['area_id' => $this->area->id]);

    $this->actingAs(User::factory()->teacher()->create(['area_id' => $this->area->id]), 'sanctum');

    $this->postJson('/api/v1/admin/users', [
        'name'     => 'Nope',
        'email'    => 'nope@test.com',
        'password' => 'password123',
        'role'     => 'manager',
        'area_id'  => $this->area->id,
    ])->assertForbidden();

    $this->postJson("/api/v1/admin/users/{$target->id}/send-email")->assertForbidden();

    $this->postJson('/api/v1/admin/users/send-emails-bulk', ['user_ids' => [$target->id]])
        ->assertForbidden();

    Mail::assertNothingSent();
});
