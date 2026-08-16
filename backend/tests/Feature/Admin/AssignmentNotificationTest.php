<?php

use App\Models\Area;
use App\Models\Department;
use App\Models\User;
use App\Notifications\GenericNotification;
use Illuminate\Contracts\Notifications\Dispatcher;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;

uses(RefreshDatabase::class);

beforeEach(function () {
    Notification::fake();

    $this->admin = User::factory()->admin()->create();
    $this->actingAs($this->admin, 'sanctum');

    $this->area = Area::factory()->create();
    $this->dept = Department::factory()->create(['area_id' => $this->area->id]);

    $this->teacher = User::factory()->teacher()->create([
        'area_id'       => $this->area->id,
        'department_id' => $this->dept->id,
    ]);
    $this->student = User::factory()->student()->create([
        'area_id'       => $this->area->id,
        'department_id' => $this->dept->id,
    ]);
});

// ─── Single assign ────────────────────────────────────────────────────────────

test('assigning a student notifies both the teacher and the student', function () {
    $this->postJson('/api/v1/admin/assignments', [
        'teacher_id' => $this->teacher->id,
        'student_id' => $this->student->id,
    ])->assertCreated();

    Notification::assertSentTo(
        $this->teacher,
        GenericNotification::class,
        fn ($notification, $channels) => $notification->type === 'assignment'
            && $notification->link === '/teacher/students'
            && str_contains($notification->description, $this->student->name)
            && in_array('database', $channels)
    );

    Notification::assertSentTo(
        $this->student,
        GenericNotification::class,
        fn ($notification, $channels) => $notification->type === 'assignment'
            && $notification->link === '/journey'
            && str_contains($notification->description, $this->teacher->name)
            && in_array('database', $channels)
    );
});

test('assignment notifications are in-app only and never email', function () {
    $this->postJson('/api/v1/admin/assignments', [
        'teacher_id' => $this->teacher->id,
        'student_id' => $this->student->id,
    ])->assertCreated();

    Notification::assertSentTo(
        $this->student,
        GenericNotification::class,
        fn ($notification, $channels) => $channels === ['database']
    );
});

test('a rejected assignment notifies nobody', function () {
    $otherAreaStudent = User::factory()->student()->create([
        'area_id' => Area::factory()->create()->id,
    ]);

    $this->postJson('/api/v1/admin/assignments', [
        'teacher_id' => $this->teacher->id,
        'student_id' => $otherAreaStudent->id,
    ])->assertStatus(422);

    Notification::assertNothingSent();
});

// ─── Notification failures must never break the assignment ────────────────────

test('a failing notification does not roll back the assignment', function () {
    $this->mock(Dispatcher::class, function ($mock) {
        $mock->shouldReceive('send')->andThrow(new RuntimeException('notify exploded'));
    });

    $this->postJson('/api/v1/admin/assignments', [
        'teacher_id' => $this->teacher->id,
        'student_id' => $this->student->id,
    ])->assertCreated();

    $this->assertDatabaseHas('teacher_student', [
        'teacher_id' => $this->teacher->id,
        'student_id' => $this->student->id,
    ]);
});

test('a failing teacher notification does not suppress the student notification', function () {
    $delivered = [];

    $this->mock(Dispatcher::class, function ($mock) use (&$delivered) {
        $mock->shouldReceive('send')->andReturnUsing(function ($notifiable, $notification) use (&$delivered) {
            if ($notifiable->id === $this->teacher->id) {
                throw new RuntimeException('notify exploded');
            }
            $delivered[] = $notifiable->id;
        });
    });

    $this->postJson('/api/v1/admin/assignments', [
        'teacher_id' => $this->teacher->id,
        'student_id' => $this->student->id,
    ])->assertCreated();

    expect($delivered)->toBe([$this->student->id]);
});

// ─── Bulk auto-assign ─────────────────────────────────────────────────────────

test('auto-assign notifies every student and sends the teacher a single summary', function () {
    $extraStudents = User::factory()->student()->count(2)->create([
        'area_id'       => $this->area->id,
        'department_id' => $this->dept->id,
    ]);

    // $this->student is also unassigned in this department, so 3 get attached.
    $this->postJson("/api/v1/admin/users/{$this->teacher->id}/auto-assign-students")
        ->assertOk()
        ->assertJsonPath('data.assigned', 3);

    foreach ($extraStudents->push($this->student) as $student) {
        Notification::assertSentTo(
            $student,
            GenericNotification::class,
            fn ($notification, $channels) => $notification->type === 'assignment'
                && $notification->link === '/journey'
                && in_array('database', $channels)
        );
    }

    // The teacher must get ONE summary row, not one per student.
    Notification::assertSentToTimes($this->teacher, GenericNotification::class, 1);

    Notification::assertSentTo(
        $this->teacher,
        GenericNotification::class,
        // Matched on a substring, not equality: the wording lives in
        // NotificationMessages and is expected to be edited. What must hold is
        // that this is the bulk summary and that it states the count.
        fn ($notification) => $notification->type === 'assignment'
            && str_contains($notification->title, 'طلاب جدد')
            && $notification->link === '/teacher/students'
            && str_contains($notification->description, '3')
    );
});

test('auto-assign with no eligible students notifies nobody', function () {
    $this->student->delete();

    $this->postJson("/api/v1/admin/users/{$this->teacher->id}/auto-assign-students")
        ->assertOk()
        ->assertJsonPath('data.assigned', 0);

    Notification::assertNothingSent();
});
