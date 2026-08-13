<?php

namespace App\Domain\Docs\Actions;

use App\Domain\Docs\DocBlocksValidator;
use App\Domain\Docs\DocSearchText;
use App\Domain\Docs\DocSlug;
use App\Models\Doc;
use Illuminate\Support\Facades\DB;

/**
 * Creates or updates a document, keeping blocks, slug, search text, and tags
 * consistent in one place so the store and update endpoints cannot drift.
 */
class SaveDoc
{
    public function __construct(
        private readonly DocBlocksValidator $validator,
        private readonly DocSearchText $searchText,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @param  array<int, int>|null  $tagIds  null leaves existing tags untouched
     */
    public function execute(?Doc $doc, array $data, ?array $tagIds = null): Doc
    {
        $isNew = $doc === null;
        $doc ??= new Doc;

        // A save that omits `blocks` (e.g. toggling visibility from the list
        // screen) must not wipe the document's content.
        $blocks = array_key_exists('blocks', $data)
            ? $this->validator->validate($data['blocks'])
            : ($doc->blocks_json ?? []);

        unset($data['blocks']);

        $title = array_key_exists('title_ar', $data) ? $data['title_ar'] : $doc->title_ar;
        $summary = array_key_exists('summary_ar', $data) ? $data['summary_ar'] : $doc->summary_ar;

        $slug = $data['slug'] ?? null;
        if ($isNew || filled($slug) || blank($doc->slug)) {
            $data['slug'] = DocSlug::make(Doc::class, $slug ?: $title, 'doc', $doc->id);
        } else {
            unset($data['slug']);
        }

        $data['blocks_json'] = $blocks;
        $data['schema_version'] = Doc::SCHEMA_VERSION;
        $data['search_text'] = $this->searchText->build($title, $summary, $blocks);

        if ($isNew && ! array_key_exists('order', $data)) {
            $data['order'] = (int) Doc::where('section_id', $data['section_id'] ?? null)->max('order') + 1;
        }

        return DB::transaction(function () use ($doc, $data, $tagIds) {
            $doc->fill($data)->save();

            if ($tagIds !== null) {
                $doc->tags()->sync($tagIds);
            }

            return $doc->fresh(['section', 'tags']);
        });
    }
}
