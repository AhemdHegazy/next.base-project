<?php

use App\Models\User;
use App\Notifications\GenericNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

/**
 * Send a real (unfaked) database notification to any user.
 *
 * NOTE: deliberately NOT named notifyManager() — tests/Feature/Manager/NotificationInboxTest.php
 * already declares that identifier at file scope and Pest loads both files into one process.
 */
function notifyUserGeneric(User $user, string $title = 'عنوان', string $body = 'نص'): void
{
    $user->notify(new GenericNotification('test', $title, $body, 'https://example.com/x'));
}

test('student sees their notification with the shared payload shape', function () {
    $student = User::factory()->student()->create();
    notifyUserGeneric($student);

    $this->actingAs($student, 'sanctum');

    $this->getJson('/api/v1/student/notifications')
        ->assertOk()
        ->assertJsonCount(1, 'data.data')
        ->assertJsonPath('data.data.0.type', 'test')
        ->assertJsonPath('data.data.0.title', 'عنوان')
        ->assertJsonPath('data.data.0.body', 'نص')
        ->assertJsonPath('data.data.0.link', 'https://example.com/x')
        ->assertJsonPath('data.data.0.read', false)
        ->assertJsonPath('data.meta.unread', 1);
});

test('teacher sees their notification with the shared payload shape', function () {
    $teacher = User::factory()->teacher()->create();
    notifyUserGeneric($teacher);

    $this->actingAs($teacher, 'sanctum');

    $this->getJson('/api/v1/teacher/notifications')
        ->assertOk()
        ->assertJsonCount(1, 'data.data')
        ->assertJsonPath('data.data.0.title', 'عنوان')
        ->assertJsonPath('data.data.0.body', 'نص')
        ->assertJsonPath('data.meta.unread', 1);
});

test('admin sees their notification with the shared payload shape', function () {
    $admin = User::factory()->admin()->create();
    notifyUserGeneric($admin);

    $this->actingAs($admin, 'sanctum');

    $this->getJson('/api/v1/admin/notifications')
        ->assertOk()
        ->assertJsonCount(1, 'data.data')
        ->assertJsonPath('data.data.0.title', 'عنوان')
        ->assertJsonPath('data.meta.unread', 1);
});

test('student can read the unread count', function () {
    $student = User::factory()->student()->create();
    notifyUserGeneric($student);

    $this->actingAs($student, 'sanctum');

    $this->getJson('/api/v1/student/notifications/unread-count')
        ->assertOk()
        ->assertJsonPath('data.count', 1);
});

test('student can mark a single notification as read', function () {
    $student = User::factory()->student()->create();
    notifyUserGeneric($student);

    $this->actingAs($student, 'sanctum');

    $id = $student->notifications()->first()->id;

    $this->postJson("/api/v1/student/notifications/{$id}/read")->assertOk();

    $this->getJson('/api/v1/student/notifications/unread-count')
        ->assertOk()
        ->assertJsonPath('data.count', 0);
});

test('student can mark all notifications as read', function () {
    $student = User::factory()->student()->create();
    notifyUserGeneric($student, 'أول');
    notifyUserGeneric($student, 'ثاني');

    $this->actingAs($student, 'sanctum');

    $this->getJson('/api/v1/student/notifications/unread-count')
        ->assertJsonPath('data.count', 2);

    $this->postJson('/api/v1/student/notifications/read-all')->assertOk();

    $this->getJson('/api/v1/student/notifications/unread-count')
        ->assertOk()
        ->assertJsonPath('data.count', 0);
});

test('a student never sees another user notifications', function () {
    $student = User::factory()->student()->create();
    $other   = User::factory()->student()->create();
    notifyUserGeneric($other, 'سر');

    $this->actingAs($student, 'sanctum');

    $this->getJson('/api/v1/student/notifications')
        ->assertOk()
        ->assertJsonCount(0, 'data.data')
        ->assertJsonPath('data.meta.unread', 0);
});

test('marking another user notification read is a no-op', function () {
    $student = User::factory()->student()->create();
    $other   = User::factory()->student()->create();
    notifyUserGeneric($other);

    $foreignId = $other->notifications()->first()->id;

    $this->actingAs($student, 'sanctum');
    $this->postJson("/api/v1/student/notifications/{$foreignId}/read")->assertOk();

    // The other user's notification must still be unread.
    expect($other->fresh()->unreadNotifications()->count())->toBe(1);
});

test('a teacher cannot reach the student notification endpoints', function () {
    $teacher = User::factory()->teacher()->create();

    $this->actingAs($teacher, 'sanctum');

    $this->getJson('/api/v1/student/notifications')->assertForbidden();
});

test('generic notification drops the mail channel when the notifiable has no email', function () {
    // NOTE: never persist a null-email user — users.email is NOT NULL unique.
    $notification = new GenericNotification('test', 'عنوان', 'نص', null, ['database', 'mail']);

    expect($notification->via(new User()))->toBe(['database']);
});

test('generic notification keeps the mail channel when an email is present', function () {
    $user = User::factory()->student()->create();
    $notification = new GenericNotification('test', 'عنوان', 'نص', null, ['database', 'mail']);

    expect($notification->via($user))->toBe(['database', 'mail']);
});

test('generic notification stores the shared data contract keys', function () {
    $student = User::factory()->student()->create();
    $student->notify(new GenericNotification('assignment', 'عنوان', 'نص', 'https://example.com/x', ['database'], ['step_id' => 7]));

    $data = $student->notifications()->first()->data;

    expect($data['type'])->toBe('assignment')
        ->and($data['title'])->toBe('عنوان')
        ->and($data['description'])->toBe('نص')
        ->and($data['link'])->toBe('https://example.com/x')
        ->and($data['step_id'])->toBe(7);
});
