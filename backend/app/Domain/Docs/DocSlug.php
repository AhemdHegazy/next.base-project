<?php

namespace App\Domain\Docs;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

/**
 * Builds a unique URL slug for docs, sections, and tags.
 *
 * Str::slug() strips Arabic entirely — Str::slug('دليل الطالب') is an empty
 * string — so an Arabic-only platform cannot derive slugs from titles the
 * usual way. When the admin gives no Latin slug we fall back to a stable
 * prefix and let the uniqueness suffix do the work.
 */
class DocSlug
{
    /** @param class-string<Model> $modelClass */
    public static function make(string $modelClass, ?string $desired, ?string $fallbackPrefix = 'doc', ?int $ignoreId = null): string
    {
        $base = Str::slug((string) $desired);

        if ($base === '') {
            $base = $fallbackPrefix ?: 'doc';
        }

        $base = Str::limit($base, 140, '');
        $slug = $base;
        $suffix = 2;

        while (self::taken($modelClass, $slug, $ignoreId)) {
            $slug = $base.'-'.$suffix;
            $suffix++;
        }

        return $slug;
    }

    /** @param class-string<Model> $modelClass */
    private static function taken(string $modelClass, string $slug, ?int $ignoreId): bool
    {
        return $modelClass::query()
            ->where('slug', $slug)
            ->when($ignoreId, fn ($query) => $query->whereKeyNot($ignoreId))
            ->exists();
    }
}
