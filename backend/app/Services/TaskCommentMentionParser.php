<?php

namespace App\Services;

/**
 * Mentions inside a task comment.
 *
 * The stored token is `@[Display Name](user-uuid)`. The id travels inside the
 * token on purpose: deleting the token deletes the mention, so there is no
 * separate list of mentioned ids that can drift out of sync with the text the
 * author actually left behind.
 *
 * The legacy form `@[Display Name]` (written before mentions were notifiable)
 * carries no id and simply parses to nothing. Those comments still render —
 * the frontend regex accepts both — they just never notified anyone, which is
 * exactly what they did before.
 *
 * Ids parsed here are UNTRUSTED: a determined user can hand-type any uuid into
 * the textarea. Callers must intersect the result with the task's real
 * mentionable set before notifying anybody.
 */
class TaskCommentMentionParser
{
    private const TOKEN = '/@\[[^\]]+\]\(([0-9a-fA-F-]{36})\)/';

    /**
     * Every user id referenced by a mention token, de-duplicated.
     *
     * @return list<string>
     */
    public function extractUserIds(string $comment): array
    {
        if (preg_match_all(self::TOKEN, $comment, $matches) === 0) {
            return [];
        }

        return array_values(array_unique(array_map('strtolower', $matches[1])));
    }
}
