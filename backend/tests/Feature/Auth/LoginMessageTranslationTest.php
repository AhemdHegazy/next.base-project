<?php

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;

uses(RefreshDatabase::class);

/**
 * The login endpoint used to answer a wrong password with the literal string
 * "auth.invalidCredentials" — Laravel returns the key verbatim when no lang
 * file defines it, and lang/{ar,en}/auth.php did not exist.
 */
test('invalid credentials return a translated message, not a raw translation key', function () {
    User::factory()->create([
        'email'    => 'login-copy@example.com',
        'password' => Hash::make('correct-password'),
    ]);

    $message = $this->postJson('/api/v1/auth/login', [
        'email'    => 'login-copy@example.com',
        'password' => 'wrong-password',
    ])
        ->assertStatus(401)
        ->assertJsonPath('error.code', 'INVALID_CREDENTIALS')
        ->json('error.message');

    expect($message)
        ->not->toContain('auth.')
        ->and($message)->toMatch('/\p{Arabic}/u');
});

test('inactive account returns a translated message, not a raw translation key', function () {
    User::factory()->create([
        'email'     => 'inactive-copy@example.com',
        'password'  => Hash::make('correct-password'),
        'is_active' => false,
    ]);

    $message = $this->postJson('/api/v1/auth/login', [
        'email'    => 'inactive-copy@example.com',
        'password' => 'correct-password',
    ])
        ->assertStatus(403)
        ->assertJsonPath('error.code', 'ACCOUNT_INACTIVE')
        ->json('error.message');

    expect($message)
        ->not->toContain('auth.')
        ->and($message)->toMatch('/\p{Arabic}/u');
});

test('every auth lang key resolves in both locales', function () {
    $keys = ['invalidCredentials', 'accountInactive', 'failed', 'password', 'throttle'];

    foreach (['ar', 'en'] as $locale) {
        foreach ($keys as $key) {
            expect(__("auth.$key", [], $locale))
                ->not->toBe("auth.$key", "auth.$key is missing from lang/$locale/auth.php");
        }
    }
});

test('the other auth endpoint messages are translated', function () {
    User::factory()->create([
        'email'    => 'logout-copy@example.com',
        'password' => Hash::make('correct-password'),
    ]);

    $login = $this->postJson('/api/v1/auth/login', [
        'email'    => 'logout-copy@example.com',
        'password' => 'correct-password',
    ])->assertOk();

    expect($login->json('message'))->toMatch('/\p{Arabic}/u');

    // Reuse the real token: logout() calls currentAccessToken()->delete(), which
    // is null under actingAs('sanctum') because that guard fakes the token.
    $logout = $this->withHeader('Authorization', 'Bearer ' . $login->json('data.access_token'))
        ->postJson('/api/v1/auth/logout')
        ->assertOk();

    expect($logout->json('message'))->toMatch('/\p{Arabic}/u');

    $forgot = $this->postJson('/api/v1/auth/forgot-password', [
        'email' => 'nobody@example.com',
    ])->assertOk();

    expect($forgot->json('message'))->toMatch('/\p{Arabic}/u');
});
