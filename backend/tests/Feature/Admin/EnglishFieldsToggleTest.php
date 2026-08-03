<?php

use App\Domain\SiteConfig\Services\SiteConfigService;
use App\Models\SiteSetting;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->admin = User::factory()->admin()->create();
});

test('english fields are enabled by default', function () {
    expect(SiteSetting::current()->english_fields_enabled)->toBeTrue();
});

test('an admin can turn the english fields off', function () {
    $this->actingAs($this->admin, 'sanctum')
        ->putJson('/api/v1/admin/site-settings', ['english_fields_enabled' => false])
        ->assertOk()
        ->assertJsonPath('data.english_fields_enabled', false);

    expect(SiteSetting::current()->fresh()->english_fields_enabled)->toBeFalse();
});

test('the public site config exposes the flag so every role can read it', function () {
    SiteSetting::current()->update(['english_fields_enabled' => false]);
    SiteConfigService::flush();

    $this->getJson('/api/v1/public/site-config')
        ->assertOk()
        ->assertJsonPath('data.english_fields_enabled', false);
});

test('saving the flag flushes the public cache so other admins are not stale', function () {
    $this->getJson('/api/v1/public/site-config')->assertJsonPath('data.english_fields_enabled', true);

    $this->actingAs($this->admin, 'sanctum')
        ->putJson('/api/v1/admin/site-settings', ['english_fields_enabled' => false])
        ->assertOk();

    $this->getJson('/api/v1/public/site-config')->assertJsonPath('data.english_fields_enabled', false);
});
