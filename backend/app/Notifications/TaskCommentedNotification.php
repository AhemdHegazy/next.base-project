<?php

namespace App\Notifications;

use App\Models\Task;
use App\Models\TaskComment;
use App\Models\User;
use App\Notifications\Concerns\TaskPayload;
use Illuminate\Notifications\Notification;

/**
 * Somebody commented on a task you are on. Goes to every RACI assignee plus
 * the reporter, minus the author — and minus anyone the comment @mentioned,
 * who gets TaskMentionedNotification instead so nobody is told twice about
 * the same comment.
 *
 * Not ShouldQueue — see TaskAssignedNotification for why.
 */
class TaskCommentedNotification extends Notification
{
    use TaskPayload;

    public function __construct(
        private readonly Task $task,
        private readonly TaskComment $comment,
        private readonly User $author,
    ) {}

    public function via(object $notifiable): array
    {
        return ['database'];
    }

    public function toDatabase(object $notifiable): array
    {
        return $this->taskPayload($this->task) + [
            'kind'            => 'task_commented',
            'comment_id'      => $this->comment->id,
            'comment_excerpt' => $this->commentExcerpt($this->comment->comment),
            'author_name'     => $this->author->name,
        ];
    }
}
