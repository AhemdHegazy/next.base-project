<?php

namespace App\Domain\Users\Actions;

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
            type: 'assignment',
            title: 'طالب جديد',
            description: "تم إسناد الطالب {$student->name} إليك.",
            link: '/teacher/students',
        ), ['teacher' => $teacher->id, 'student' => $student->id]);

        $this->send($student, new GenericNotification(
            type: 'assignment',
            title: 'تم إسنادك إلى ميسر',
            description: "تم إسنادك إلى الميسر {$teacher->name}.",
            link: '/journey',
            channels: ['database', 'mail'],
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
                type: 'assignment',
                title: 'تم إسنادك إلى ميسر',
                description: "تم إسنادك إلى الميسر {$teacher->name}.",
                link: '/journey',
                channels: ['database', 'mail'],
            ), ['teacher' => $teacher->id, 'student' => $student->id]);
        }

        if ($students->isEmpty()) {
            return;
        }

        $this->send($teacher, new GenericNotification(
            type: 'assignment',
            title: 'طلاب جدد',
            description: 'تم إسناد '.$students->count().' طالباً إليك.',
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
