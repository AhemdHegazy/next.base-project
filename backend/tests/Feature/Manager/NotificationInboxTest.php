<?php

use App\Models\ReportLink;
use App\Models\User;
use App\Notifications\ReportLinkNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->manager    = User::factory()->manager()->create();
    $this->reportLink = ReportLink::factory()->create([
        'title'       => 'تقرير الحضور',
        'description' => 'تقرير حضور الطلاب الشهري',
        'link'        => 'https://example.com/attendance',
    ]);
});

/** Send a real (unfaked) database notification to the given manager. */
function notifyManager(User $manager, ReportLink $reportLink): void
{
    $manager->notify(new ReportLinkNotification($reportLink, ['database']));
}

test('manager sees a notification after an admin notifies', function () {
    notifyManager($this->manager, $this->reportLink);

    $this->actingAs($this->manager, 'sanctum');

    $this->getJson('/api/v1/manager/notifications')
        ->assertOk()
        ->assertJsonCount(1, 'data.data')
        ->assertJsonPath('data.data.0.title', 'تقرير الحضور')
        ->assertJsonPath('data.data.0.body', 'تقرير حضور الطلاب الشهري')
        ->assertJsonPath('data.data.0.link', 'https://example.com/attendance')
        ->assertJsonPath('data.data.0.read', false)
        ->assertJsonPath('data.meta.unread', 1);
});

test('manager can read the unread count', function () {
    notifyManager($this->manager, $this->reportLink);

    $this->actingAs($this->manager, 'sanctum');

    $this->getJson('/api/v1/manager/notifications/unread-count')
        ->assertOk()
        ->assertJsonPath('data.count', 1);
});

test('manager can mark a single notification as read', function () {
    notifyManager($this->manager, $this->reportLink);
    $id = $this->manager->notifications()->first()->id;

    $this->actingAs($this->manager, 'sanctum');

    $this->postJson("/api/v1/manager/notifications/{$id}/read")->assertOk();

    $this->getJson('/api/v1/manager/notifications/unread-count')
        ->assertOk()
        ->assertJsonPath('data.count', 0);

    $this->getJson('/api/v1/manager/notifications')
        ->assertOk()
        ->assertJsonPath('data.data.0.read', true);
});

test('manager can mark all notifications as read', function () {
    notifyManager($this->manager, $this->reportLink);
    notifyManager($this->manager, ReportLink::factory()->create());

    $this->actingAs($this->manager, 'sanctum');

    $this->getJson('/api/v1/manager/notifications/unread-count')->assertJsonPath('data.count', 2);

    $this->postJson('/api/v1/manager/notifications/read-all')->assertOk();

    $this->getJson('/api/v1/manager/notifications/unread-count')
        ->assertOk()
        ->assertJsonPath('data.count', 0);
});

test('a manager cannot see another managers notifications', function () {
    $other = User::factory()->manager()->create();
    notifyManager($other, $this->reportLink);

    $this->actingAs($this->manager, 'sanctum');

    $this->getJson('/api/v1/manager/notifications')
        ->assertOk()
        ->assertJsonCount(0, 'data.data')
        ->assertJsonPath('data.meta.unread', 0);
});

test('a manager cannot mark another managers notification as read', function () {
    $other = User::factory()->manager()->create();
    notifyManager($other, $this->reportLink);
    $id = $other->notifications()->first()->id;

    $this->actingAs($this->manager, 'sanctum');

    $this->postJson("/api/v1/manager/notifications/{$id}/read")->assertOk();

    expect($other->unreadNotifications()->count())->toBe(1);
});

test('non-manager cannot access the manager notification inbox', function () {
    $this->actingAs(User::factory()->teacher()->create(), 'sanctum');

    $this->getJson('/api/v1/manager/notifications')->assertForbidden();
});
