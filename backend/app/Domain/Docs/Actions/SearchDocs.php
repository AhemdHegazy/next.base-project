<?php

namespace App\Domain\Docs\Actions;

use App\Models\Doc;
use App\Models\DocSearchLog;
use App\Models\User;
use Illuminate\Database\Eloquent\Collection;

/**
 * Searches the documents one audience may read, and records the query.
 *
 * Plain LIKE over the denormalised `search_text`, matching how every other
 * search in this codebase works — there is no Scout and no FULLTEXT index.
 */
class SearchDocs
{
    public const MAX_RESULTS = 30;

    /**
     * @param  array<int, int>  $tagIds
     * @return Collection<int, Doc>
     */
    public function execute(string $audience, ?string $query, array $tagIds = [], ?User $user = null): Collection
    {
        $term = trim((string) $query);

        $results = Doc::query()
            ->visibleTo($audience)
            ->with(['section:id,title_ar,slug,icon', 'tags:id,name_ar,slug,color'])
            ->when($term !== '', function ($builder) use ($term) {
                $like = '%'.$term.'%';
                $builder->where(function ($inner) use ($like) {
                    $inner->where('title_ar', 'like', $like)
                        ->orWhere('summary_ar', 'like', $like)
                        ->orWhere('search_text', 'like', $like);
                });
            })
            ->when($tagIds !== [], function ($builder) use ($tagIds) {
                // whereHas per tag, so several tags narrow the result rather
                // than widening it — "this doc has ALL of these tags".
                foreach ($tagIds as $tagId) {
                    $builder->whereHas('tags', fn ($tag) => $tag->where('doc_tags.id', $tagId));
                }
            })
            ->orderBy('order')
            ->orderBy('id')
            ->limit(self::MAX_RESULTS)
            ->get();

        $this->log($user, $term, $results->count(), $audience);

        return $results;
    }

    /** Guests are never logged; their history stays in localStorage. */
    private function log(?User $user, string $term, int $count, string $audience): void
    {
        if ($user === null || $term === '') {
            return;
        }

        DocSearchLog::create([
            'user_id' => $user->id,
            'query' => mb_substr($term, 0, 191),
            'results_count' => $count,
            'audience' => $audience,
        ]);
    }
}
