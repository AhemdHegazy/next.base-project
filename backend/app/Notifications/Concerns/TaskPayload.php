<?php

namespace App\Notifications\Concerns;

use App\Models\Task;

/**
 * The keys every task notification shares. The frontend's NotificationBell
 * routes on `task_id` and titles on `task_title`, so both must always be
 * present regardless of `kind`.
 */
trait TaskPayload
{
    /** @return array<string, mixed> */
    protected function taskPayload(Task $task): array
    {
        return [
            'task_id'      => $task->id,
            'task_title'   => $task->title,
            'project_id'   => $task->project_id,
            'project_name' => $task->project?->name,
        ];
    }

    /**
     * A one-line preview of a comment for the bell dropdown. Mention tokens
     * are flattened from `@[Name](uuid)` (or the legacy `@[Name]`) to a plain
     * `@Name` so a raw uuid never leaks into the notification text.
     */
    protected function commentExcerpt(string $comment, int $limit = 140): string
    {
        $plain = preg_replace('/@\[([^\]]+)\](?:\([0-9a-f-]{36}\))?/i', '@$1', $comment) ?? $comment;
        $plain = trim(preg_replace('/\s+/', ' ', $plain) ?? $plain);

        return mb_strlen($plain) > $limit
            ? mb_substr($plain, 0, $limit - 1) . '…'
            : $plain;
    }
}
