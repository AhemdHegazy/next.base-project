<?php

use App\Mail\TemporaryPasswordMail;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;

uses(RefreshDatabase::class);

beforeEach(function () {
    Mail::fake();

    $this->admin = User::factory()->admin()->create();
    $this->actingAs($this->admin, 'sanctum');
});

// ─── Happy path ───────────────────────────────────────────────────────────────

test('admin can set a teacher password and the new password actually hashes', function () {
    $teacher = User::factory()->teacher()->create();

    $this->postJson("/api/v1/admin/users/{$teacher->id}/password", [
        'password'              => 'newpassword123',
        'password_confirmation' => 'newpassword123',
    ])->assertOk()
      ->assertJsonPath('success', true);

    // Asserting on the hash rather than a login round-trip also proves the model's
    // `hashed` cast is not double-hashing what SetUserPassword already hashed.
    expect(Hash::check('newpassword123', $teacher->fresh()->password))->toBeTrue();
});

test('admin can set a student and a manager password too', function () {
    foreach ([User::factory()->student()->create(), User::factory()->manager()->create()] as $target) {
        $this->postJson("/api/v1/admin/users/{$target->id}/password", [
            'password'              => 'anotherpass456',
            'password_confirmation' => 'anotherpass456',
        ])->assertOk();

        expect(Hash::check('anotherpass456', $target->fresh()->password))->toBeTrue();
    }
});

// ─── Validation ───────────────────────────────────────────────────────────────

test('a password under 8 characters is rejected', function () {
    $teacher = User::factory()->teacher()->create();
    $before  = $teacher->password;

    $this->postJson("/api/v1/admin/users/{$teacher->id}/password", [
        'password'              => 'short',
        'password_confirmation' => 'short',
    ])->assertUnprocessable()
      ->assertJsonValidationErrors(['password']);

    expect($teacher->fresh()->password)->toBe($before);
});

test('a mismatched confirmation is rejected', function () {
    $teacher = User::factory()->teacher()->create();
    $before  = $teacher->password;

    $this->postJson("/api/v1/admin/users/{$teacher->id}/password", [
        'password'              => 'newpassword123',
        'password_confirmation' => 'differentpassword',
    ])->assertUnprocessable()
      ->assertJsonValidationErrors(['password']);

    expect($teacher->fresh()->password)->toBe($before);
});

// ─── notify flag ──────────────────────────────────────────────────────────────

test('notify true emails the new password to the user', function () {
    $teacher = User::factory()->teacher()->create();

    $this->postJson("/api/v1/admin/users/{$teacher->id}/password", [
        'password'              => 'newpassword123',
        'password_confirmation' => 'newpassword123',
        'notify'                => true,
    ])->assertOk();

    Mail::assertSent(
        TemporaryPasswordMail::class,
        fn ($mail) => $mail->hasTo($teacher->email) && $mail->temporaryPassword === 'newpassword123'
    );
});

test('notify false sends nothing', function () {
    $teacher = User::factory()->teacher()->create();

    $this->postJson("/api/v1/admin/users/{$teacher->id}/password", [
        'password'              => 'newpassword123',
        'password_confirmation' => 'newpassword123',
        'notify'                => false,
    ])->assertOk();

    Mail::assertNothingSent();
});

test('the password change survives a dead mail transport', function () {
    // Constraint 4: emailing is best-effort — it must never fail the request,
    // and never undo a password that is already saved.
    Mail::shouldReceive('to')->andThrow(new RuntimeException('smtp down'));

    $teacher = User::factory()->teacher()->create();

    $this->postJson("/api/v1/admin/users/{$teacher->id}/password", [
        'password'              => 'newpassword123',
        'password_confirmation' => 'newpassword123',
        'notify'                => true,
    ])->assertOk();

    expect(Hash::check('newpassword123', $teacher->fresh()->password))->toBeTrue();
});

// ─── Authorisation ────────────────────────────────────────────────────────────

test('targeting an admin is rejected with 422', function () {
    $other  = User::factory()->admin()->create();
    $before = $other->password;

    // abort_if() emits {"message": "..."} with no `errors` key, so only the status
    // is assertable here — there is no field-level validation error to read.
    $this->postJson("/api/v1/admin/users/{$other->id}/password", [
        'password'              => 'newpassword123',
        'password_confirmation' => 'newpassword123',
    ])->assertStatus(422);

    expect($other->fresh()->password)->toBe($before);
});

test('a non-admin cannot set anyone password', function () {
    $teacher = User::factory()->teacher()->create();
    $student = User::factory()->student()->create();
    $before  = $student->password;

    $this->actingAs($teacher, 'sanctum');

    $this->postJson("/api/v1/admin/users/{$student->id}/password", [
        'password'              => 'newpassword123',
        'password_confirmation' => 'newpassword123',
    ])->assertForbidden();

    expect($student->fresh()->password)->toBe($before);
});
