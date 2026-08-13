<?php

namespace App\Domain\Docs;

/**
 * Flattens a document into the plain text that search matches against.
 *
 * Searching the JSON column directly would match markdown syntax and block
 * keys ("rich_text", "caption") as if they were content, so the readable text
 * is denormalised into `docs.search_text` on every save instead.
 */
class DocSearchText
{
    private const MAX_LENGTH = 60000;

    /** @param array<int, array<string, mixed>> $blocks */
    public function build(?string $title, ?string $summary, array $blocks): string
    {
        $parts = [$title, $summary];

        foreach ($blocks as $block) {
            $type = $block['type'] ?? null;

            if ($type === 'rich_text' || $type === 'callout') {
                $parts[] = $this->stripMarkdown((string) ($block['markdown'] ?? ''));

                continue;
            }

            if ($type === 'image') {
                $parts[] = $block['alt'] ?? null;
                $parts[] = $block['caption'] ?? null;

                continue;
            }

            if ($type === 'video') {
                $parts[] = $block['caption'] ?? null;
            }
        }

        $text = implode(' ', array_filter(array_map('trim', array_map('strval', $parts))));
        $text = preg_replace('/\s+/u', ' ', $text) ?? $text;

        return mb_substr(trim($text), 0, self::MAX_LENGTH);
    }

    /** Keeps the words, drops the syntax — link text survives, the URL does not. */
    private function stripMarkdown(string $markdown): string
    {
        $text = preg_replace('/```.*?```/su', ' ', $markdown) ?? $markdown;
        $text = preg_replace('/`([^`]*)`/u', '$1', $text) ?? $text;
        $text = preg_replace('/!\[([^\]]*)\]\([^)]*\)/u', '$1', $text) ?? $text;
        $text = preg_replace('/\[([^\]]*)\]\([^)]*\)/u', '$1', $text) ?? $text;
        $text = preg_replace('/^\s{0,3}#{1,6}\s+/mu', '', $text) ?? $text;
        $text = preg_replace('/^\s{0,3}>\s?/mu', '', $text) ?? $text;
        $text = preg_replace('/^\s{0,3}([-*+]|\d+\.)\s+/mu', '', $text) ?? $text;
        $text = preg_replace('/(\*\*|__|\*|_|~~)/u', '', $text) ?? $text;

        return $text;
    }
}
