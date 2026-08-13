<?php

use App\Models\Conversation;
use App\Models\Message;
use App\Models\TeacherStudent;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->teacher = User::factory()->teacher()->create();
    $this->student = User::factory()->student()->create();

    TeacherStudent::create([
        'teacher_id' => $this->teacher->id,
        'student_id' => $this->student->id,
        'assigned_by' => $this->teacher->id,
        'assigned_at' => now(),
    ]);
});

test('a teacher sends a text message and the thread is created on demand', function () {
    $this->actingAs($this->teacher, 'sanctum')
        ->postJson("/api/v1/teacher/chat/conversations/{$this->student->id}/messages", [
            'type' => 'text',
            'body' => 'مرحبًا بك في الرحلة',
        ])
        ->assertCreated()
        ->assertJsonPath('data.type', 'text')
        ->assertJsonPath('data.body', 'مرحبًا بك في الرحلة')
        ->assertJsonPath('data.is_mine', true)
        ->assertJsonPath('data.read', false);

    $conversation = Conversation::where('teacher_id', $this->teacher->id)
        ->where('student_id', $this->student->id)
        ->first();

    expect($conversation)->not->toBeNull()
        ->and($conversation->last_message_at)->not->toBeNull();

    $message = Message::where('conversation_id', $conversation->id)->first();

    expect($message->sender_id)->toBe($this->teacher->id)
        ->and($message->read_at)->toBeNull();
});

test('the student sees the message as incoming and reading it flips the teacher ticks', function () {
    $this->actingAs($this->teacher, 'sanctum')
        ->postJson("/api/v1/teacher/chat/conversations/{$this->student->id}/messages", [
            'type' => 'text', 'body' => 'كيف حالك؟',
        ])->assertCreated();

    $this->actingAs($this->student, 'sanctum')
        ->getJson('/api/v1/student/chat/messages')
        ->assertOk()
        ->assertJsonPath('data.messages.0.is_mine', false)
        ->assertJsonPath('data.messages.0.read', false)
        ->assertJsonPath('data.conversation.teacher.id', $this->teacher->id);

    $this->actingAs($this->student, 'sanctum')
        ->postJson('/api/v1/student/chat/read')
        ->assertOk()
        ->assertJsonPath('data.unread_total', 0);

    expect(Message::first()->read_at)->not->toBeNull();

    // The teacher now sees their own message as read (✓✓).
    $this->actingAs($this->teacher, 'sanctum')
        ->getJson("/api/v1/teacher/chat/conversations/{$this->student->id}/messages")
        ->assertOk()
        ->assertJsonPath('data.messages.0.is_mine', true)
        ->assertJsonPath('data.messages.0.read', true);
});

test('unread counts track sends and reads for both roles', function () {
    $this->actingAs($this->student, 'sanctum')
        ->getJson('/api/v1/student/chat/unread-count')
        ->assertOk()
        ->assertJsonPath('data.count', 0);

    $this->actingAs($this->teacher, 'sanctum')
        ->postJson("/api/v1/teacher/chat/conversations/{$this->student->id}/messages", [
            'type' => 'text', 'body' => 'رسالة أولى',
        ])->assertCreated();

    // The sender never counts their own message.
    $this->actingAs($this->teacher, 'sanctum')
        ->getJson('/api/v1/teacher/chat/unread-count')
        ->assertOk()
        ->assertJsonPath('data.count', 0);

    $this->actingAs($this->student, 'sanctum')
        ->getJson('/api/v1/student/chat/unread-count')
        ->assertOk()
        ->assertJsonPath('data.count', 1);

    $this->actingAs($this->student, 'sanctum')->postJson('/api/v1/student/chat/read')->assertOk();

    $this->actingAs($this->student, 'sanctum')
        ->getJson('/api/v1/student/chat/unread-count')
        ->assertOk()
        ->assertJsonPath('data.count', 0);

    // Reply flows the other way.
    $this->actingAs($this->student, 'sanctum')
        ->postJson('/api/v1/student/chat/messages', ['type' => 'text', 'body' => 'بخير، شكرًا'])
        ->assertCreated();

    $this->actingAs($this->teacher, 'sanctum')
        ->getJson('/api/v1/teacher/chat/unread-count')
        ->assertOk()
        ->assertJsonPath('data.count', 1);
});

test('a teacher cannot message a student who is not assigned to them', function () {
    $stranger = User::factory()->student()->create();

    $this->actingAs($this->teacher, 'sanctum')
        ->postJson("/api/v1/teacher/chat/conversations/{$stranger->id}/messages", [
            'type' => 'text', 'body' => 'مرحبًا',
        ])
        ->assertForbidden();

    $this->actingAs($this->teacher, 'sanctum')
        ->getJson("/api/v1/teacher/chat/conversations/{$stranger->id}/messages")
        ->assertForbidden();

    expect(Conversation::where('student_id', $stranger->id)->exists())->toBeFalse();
});

test('a second student only ever reaches their own thread', function () {
    $otherTeacher = User::factory()->teacher()->create();
    $otherStudent = User::factory()->student()->create();
    TeacherStudent::create([
        'teacher_id' => $otherTeacher->id,
        'student_id' => $otherStudent->id,
        'assigned_by' => $otherTeacher->id,
        'assigned_at' => now(),
    ]);

    $this->actingAs($this->teacher, 'sanctum')
        ->postJson("/api/v1/teacher/chat/conversations/{$this->student->id}/messages", [
            'type' => 'text', 'body' => 'سر بين اثنين',
        ])->assertCreated();

    $response = $this->actingAs($otherStudent, 'sanctum')
        ->getJson('/api/v1/student/chat/messages')
        ->assertOk()
        ->assertJsonPath('data.conversation.teacher.id', $otherTeacher->id);

    expect($response->json('data.messages'))->toBe([]);

    $this->actingAs($otherStudent, 'sanctum')
        ->getJson('/api/v1/student/chat/unread-count')
        ->assertOk()
        ->assertJsonPath('data.count', 0);
});

test('a student with no assigned teacher gets a null teacher instead of an error', function () {
    $orphan = User::factory()->student()->create();

    $this->actingAs($orphan, 'sanctum')
        ->getJson('/api/v1/student/chat/conversation')
        ->assertOk()
        ->assertJsonPath('data.teacher', null)
        ->assertJsonPath('data.unread_count', 0);

    $this->actingAs($orphan, 'sanctum')
        ->getJson('/api/v1/student/chat/messages')
        ->assertNotFound();
});

test('an image attachment is stored on the public disk and serialized with a url', function () {
    Storage::fake('public');

    $response = $this->actingAs($this->teacher, 'sanctum')
        ->post("/api/v1/teacher/chat/conversations/{$this->student->id}/messages", [
            'type' => 'image',
            'attachment' => UploadedFile::fake()->image('a.jpg'),
        ], ['Accept' => 'application/json'])
        ->assertCreated()
        ->assertJsonPath('data.type', 'image');

    $message = Message::first();

    expect($message->attachment_path)->not->toBeNull()
        ->and($message->attachment_name)->toBe('a.jpg')
        ->and($response->json('data.attachment.url'))->not->toBeNull();

    Storage::disk('public')->assertExists($message->attachment_path);
});

/**
 * Attachments are served from the app's own origin, where the bearer token
 * lives in sessionStorage — so a renderable attachment is a session-stealing
 * XSS, not just a bad upload. Only inert formats may be stored.
 */
test('a file attachment the browser would render as markup is rejected', function (string $name, string $mime) {
    Storage::fake('public');

    $this->actingAs($this->teacher, 'sanctum')
        ->post("/api/v1/teacher/chat/conversations/{$this->student->id}/messages", [
            'type' => 'file',
            'attachment' => UploadedFile::fake()->createWithContent($name, '<script>alert(1)</script>'),
        ], ['Accept' => 'application/json'])
        ->assertStatus(422)
        ->assertJsonValidationErrors('attachment');

    expect(Message::count())->toBe(0);
    expect(Storage::disk('public')->allFiles())->toBeEmpty();
})->with([
    'html' => ['payload.html', 'text/html'],
    'svg' => ['payload.svg', 'image/svg+xml'],
    'xhtml' => ['payload.xhtml', 'application/xhtml+xml'],
    'php' => ['payload.php', 'application/x-httpd-php'],
]);

test('a legitimate document attachment is still accepted', function () {
    Storage::fake('public');

    $this->actingAs($this->teacher, 'sanctum')
        ->post("/api/v1/teacher/chat/conversations/{$this->student->id}/messages", [
            'type' => 'file',
            'attachment' => UploadedFile::fake()->create('notes.pdf', 12, 'application/pdf'),
        ], ['Accept' => 'application/json'])
        ->assertCreated()
        ->assertJsonPath('data.type', 'file');

    expect(Message::first()->attachment_name)->toBe('notes.pdf');
});

test('a text message may not smuggle an attachment past the type rules', function () {
    Storage::fake('public');

    $this->actingAs($this->teacher, 'sanctum')
        ->post("/api/v1/teacher/chat/conversations/{$this->student->id}/messages", [
            'type' => 'text',
            'body' => 'مرحبا',
            'attachment' => UploadedFile::fake()->createWithContent('payload.html', '<script>alert(1)</script>'),
        ], ['Accept' => 'application/json'])
        ->assertStatus(422)
        ->assertJsonValidationErrors('attachment');

    expect(Storage::disk('public')->allFiles())->toBeEmpty();
});

test('a message with neither a body nor an attachment is rejected', function () {
    $this->actingAs($this->teacher, 'sanctum')
        ->postJson("/api/v1/teacher/chat/conversations/{$this->student->id}/messages", ['type' => 'text'])
        ->assertStatus(422)
        ->assertJsonValidationErrors(['body']);
});

test('the teacher conversation list shows every assigned student with previews and unread pills', function () {
    $quiet = User::factory()->student()->create();
    TeacherStudent::create([
        'teacher_id' => $this->teacher->id,
        'student_id' => $quiet->id,
        'assigned_by' => $this->teacher->id,
        'assigned_at' => now(),
    ]);

    $this->actingAs($this->student, 'sanctum')
        ->postJson('/api/v1/student/chat/messages', ['type' => 'text', 'body' => 'عندي سؤال'])
        ->assertCreated();

    $rows = $this->actingAs($this->teacher, 'sanctum')
        ->getJson('/api/v1/teacher/chat/conversations')
        ->assertOk()
        ->json('data.data');

    expect($rows)->toHaveCount(2)
        // The live thread sorts first.
        ->and($rows[0]['student']['id'])->toBe($this->student->id)
        ->and($rows[0]['unread_count'])->toBe(1)
        ->and($rows[0]['last_message']['preview'])->toBe('عندي سؤال')
        ->and($rows[0]['last_message']['is_mine'])->toBeFalse()
        ->and($rows[1]['student']['id'])->toBe($quiet->id)
        ->and($rows[1]['last_message'])->toBeNull()
        ->and($rows[1]['unread_count'])->toBe(0);
});

test('after_id returns only the newer rows so polling stays cheap', function () {
    $first = $this->actingAs($this->teacher, 'sanctum')
        ->postJson("/api/v1/teacher/chat/conversations/{$this->student->id}/messages", [
            'type' => 'text', 'body' => 'الأولى',
        ])->json('data.id');

    $this->actingAs($this->teacher, 'sanctum')
        ->postJson("/api/v1/teacher/chat/conversations/{$this->student->id}/messages", [
            'type' => 'text', 'body' => 'الثانية',
        ])->assertCreated();

    $messages = $this->actingAs($this->student, 'sanctum')
        ->getJson("/api/v1/student/chat/messages?after_id={$first}")
        ->assertOk()
        ->json('data.messages');

    expect($messages)->toHaveCount(1)
        ->and($messages[0]['body'])->toBe('الثانية');
});
