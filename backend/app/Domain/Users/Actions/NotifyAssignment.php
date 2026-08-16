<?php

namespace App\Domain\Users\Actions;

use App\Domain\Notifications\NotificationMessages;
use App\Models\User;
use App\Notifications\GenericNotification;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Log;

/**
 * In-app (database) notifications for teacher/student assignment events.
 *
 * Always called AFTER the pivot write has committed. Every dispatch is
 * best-effort and individually guarded: a notification failure must never
 * bubble up into the assignment request, and one failure must never suppress
 * the remaining deliveries.
 */
class NotifyAssignment
{
    /** Notify one student + their teacher that the student was assigned. */
    public function forSingle(User $teacher, User $student): void
    {
        $this->send($teacher, new GenericNotification(
            ...NotificationMessages::studentAssignedToTeacher($student->name),
            type: 'assignment',
            link: '/teacher/students',
        ), ['teacher' => $teacher->id, 'student' => $student->id]);

        $this->send($student, new GenericNotification(
            ...NotificationMessages::teacherAssignedToStudent($teacher->name),
            type: 'assignment',
            link: '/journey',
            channels: ['database', 'mail'],
        ), ['teacher' => $teacher->id, 'student' => $student->id]);
    }

    /**
     * Notify only the teacher that a student enrolled themselves through the
     * invite link.
     *
     * Deliberately not {@see forSingle}: that path also mails the student "you
     * were assigned to X", which is news when an admin does it and noise when
     * the student picked the facilitator seconds earlier and is already signed in.
     */
    public function forSelfEnrolled(User $teacher, User $student): void
    {
        $this->send($teacher, new GenericNotification(
            ...NotificationMessages::studentSelfEnrolled($student->name),
            type: 'assignment',
            link: '/teacher/students',
        ), ['teacher' => $teacher->id, 'student' => $student->id]);
    }

    /**
     * Notify each student individually + the teacher once, for a bulk auto-assign.
     *
     * The teacher gets a single summary row — never one row per student.
     *
     * @param  Collection<int,User>  $students
     */
    public function forBulk(User $teacher, Collection $students): void
    {
        foreach ($students as $student) {
            $this->send($student, new GenericNotification(
                ...NotificationMessages::teacherAssignedToStudent($teacher->name),
                type: 'assignment',
                link: '/journey',
                channels: ['database', 'mail'],
            ), ['teacher' => $teacher->id, 'student' => $student->id]);
        }

        if ($students->isEmpty()) {
            return;
        }

        $this->send($teacher, new GenericNotification(
            ...NotificationMessages::studentsAssignedInBulk($students->count()),
            type: 'assignment',
            link: '/teacher/students',
        ), ['teacher' => $teacher->id, 'count' => $students->count()]);
    }

    /**
     * Dispatch one notification, swallowing any failure so the caller's
     * request (and the already-committed assignment) is never affected.
     *
     * @param  array<string,mixed>  $context
     */
    private function send(User $notifiable, GenericNotification $notification, array $context): void
    {
        try {
            $notifiable->notify($notification);
        } catch (\Throwable $e) {
            Log::warning('Assignment notification failed', $context + ['e' => $e->getMessage()]);
        }
    }
}
