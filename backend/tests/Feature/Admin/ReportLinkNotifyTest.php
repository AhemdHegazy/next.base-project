<?php

use App\Models\ReportLink;
use App\Models\User;
use App\Notifications\ReportLinkNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;

uses(RefreshDatabase::class);

beforeEach(function () {
    Notification::fake();

    $this->reportLink      = ReportLink::factory()->create();
    $this->managers        = User::factory()->manager()->count(2)->create();
    $this->inactiveManager = User::factory()->manager()->inactive()->create();
    $this->teacher         = User::factory()->teacher()->create();

    $this->actingAs(User::factory()->admin()->create(), 'sanctum');
});

test('notify sends a database notification to active managers only', function () {
    $this->postJson("/api/v1/admin/report-links/{$this->reportLink->id}/notify")
        ->assertOk()
        ->assertJsonPath('data.notified', 2);

    Notification::assertSentTo(
        $this->managers,
        ReportLinkNotification::class,
        fn ($notification, $channels) => in_array('database', $channels)
            && $notification->reportLink->is($this->reportLink)
    );

    Notification::assertNotSentTo($this->inactiveManager, ReportLinkNotification::class);
    Notification::assertNotSentTo($this->teacher, ReportLinkNotification::class);
});

test('notify-email sends a mail notification to active managers only', function () {
    $this->postJson("/api/v1/admin/report-links/{$this->reportLink->id}/notify-email")
        ->assertOk()
        ->assertJsonPath('data.notified', 2);

    Notification::assertSentTo(
        $this->managers,
        ReportLinkNotification::class,
        fn ($notification, $channels) => in_array('mail', $channels)
            && $notification->reportLink->is($this->reportLink)
    );

    Notification::assertNotSentTo($this->inactiveManager, ReportLinkNotification::class);
    Notification::assertNotSentTo($this->teacher, ReportLinkNotification::class);
});

test('non-admin cannot notify managers', function () {
    $this->actingAs($this->teacher, 'sanctum');

    $this->postJson("/api/v1/admin/report-links/{$this->reportLink->id}/notify")->assertForbidden();
    $this->postJson("/api/v1/admin/report-links/{$this->reportLink->id}/notify-email")->assertForbidden();

    Notification::assertNothingSent();
});
