<?php

namespace App\Services;

use App\Models\Task;
use App\Models\TaskAssignment;
use App\Models\TaskComment;
use App\Models\User;
use App\Notifications\TaskCommentedNotification;
use App\Notifications\TaskMentionedNotification;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;

/**
 * Task comments and the notifications they fan out.
 *
 * Two audiences, and a person is only ever in one of them for a given comment:
 *
 *  - **Mentioned** — named with an `@[Name](user-uuid)` token. They get
 *    TaskMentionedNotification.
 *  - **Participants** — everyone else on the task (all four RACI roles plus
 *    the reporter). They get TaskCommentedNotification.
 *
 * The author is in neither. A mention REPLACES the plain comment notification
 * rather than adding to it, so nobody gets two bells and two chimes for one
 * comment.
 */
class TaskCommentService
{
    public function __construct(
        private readonly TaskCommentMentionParser $mentions,
    ) {}

    public function create(Task $task, string $body, User $author): TaskComment
    {
        return DB::transaction(function () use ($task, $body, $author): TaskComment {
            $comment = $task->comments()->create([
                'user_id' => $author->id,
                'comment' => $body,
            ]);

            $comment->load('user');

            $mentioned = $this->resolveMentions($task, $body)
                ->reject(fn (User $u) => $u->id === $author->id)
                ->values();

            $mentionedIds = $mentioned->pluck('id')->all();

            $participants = $this->participants($task)
                ->reject(fn (User $u) => $u->id === $author->id)
                ->reject(fn (User $u) => in_array($u->id, $mentionedIds, true))
                ->values();

            // Deferred past the commit: a rollback must not leave bell rows
            // pointing at a comment that never persisted.
            if ($mentioned->isNotEmpty()) {
                $notification = new TaskMentionedNotification($task, $comment, $author);
                DB::afterCommit(fn () => Notification::send($mentioned, $notification));
            }

            if ($participants->isNotEmpty()) {
                $notification = new TaskCommentedNotification($task, $comment, $author);
                DB::afterCommit(fn () => Notification::send($participants, $notification));
            }

            return $comment;
        });
    }

    /**
     * Everyone who should hear about activity on this task: every RACI
     * assignee with a login, plus the reporter.
     *
     * @return Collection<int, User>
     */
    public function participants(Task $task): Collection
    {
        $task->loadMissing('assignments.employee.user', 'reporter');

        $users = $task->assignments
            ->map(fn (TaskAssignment $a) => $a->employee?->user)
            ->filter();

        if ($task->reporter !== null) {
            $users->push($task->reporter);
        }

        return $users
            ->filter(fn (User $u) => ! $u->isSuspended())
            ->unique('id')
            ->values();
    }

    /**
     * The people the comment box may offer for @mention, shaped for
     * TaskResource. Only users who can actually be notified appear — an
     * employee with no linked account cannot receive a bell, so offering them
     * would be a dead end.
     *
     * @return list<array{user_id: string, employee_id: string|null, name: string, label: string}>
     */
    public function mentionables(Task $task): array
    {
        $task->loadMissing('assignments.employee.user', 'reporter');

        $seen = [];
        $list = [];

        if ($task->reporter !== null && ! $task->reporter->isSuspended()) {
            $seen[$task->reporter->id] = true;
            $list[] = [
                'user_id'     => $task->reporter->id,
                'employee_id' => $task->reporter->employee?->id,
                'name'        => $task->reporter->name,
                'label'       => 'Reporter',
            ];
        }

        foreach ($task->assignments as $assignment) {
            $user = $assignment->employee?->user;

            if ($user === null || $user->isSuspended() || isset($seen[$user->id])) {
                continue;
            }

            $seen[$user->id] = true;
            $list[] = [
                'user_id'     => $user->id,
                'employee_id' => $assignment->employee_id,
                'name'        => $assignment->employee->display_name,
                'label'       => $assignment->raci_role->label(),
            ];
        }

        return $list;
    }

    /**
     * Mention tokens resolved to real users.
     *
     * Parsed ids are untrusted — anyone can type `@[Someone](any-uuid)` by
     * hand — so they are intersected with the task's own mentionable set. A
     * uuid that is not on this task is silently dropped rather than becoming a
     * way to spam arbitrary accounts.
     *
     * @return Collection<int, User>
     */
    private function resolveMentions(Task $task, string $body): Collection
    {
        $ids = $this->mentions->extractUserIds($body);

        if ($ids === []) {
            return collect();
        }

        $allowed = array_map(
            'strtolower',
            array_column($this->mentionables($task), 'user_id'),
        );

        $valid = array_values(array_intersect($ids, $allowed));

        if ($valid === []) {
            return collect();
        }

        return User::query()
            ->whereIn(DB::raw('LOWER(id)'), $valid)
            ->whereNull('suspended_at')
            ->get();
    }
}
