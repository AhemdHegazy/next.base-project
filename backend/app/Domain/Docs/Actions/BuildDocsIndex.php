<?php

namespace App\Domain\Docs\Actions;

use App\Domain\Docs\DocAudience;
use App\Http\Resources\DocSummaryResource;
use App\Http\Resources\DocTagResource;
use App\Models\Doc;
use App\Models\DocSection;

/**
 * Builds the docs-centre sidebar for one audience: sections holding the
 * documents that reader may open, plus the tags those documents actually use.
 */
class BuildDocsIndex
{
    /** Documents with no section are grouped under this heading. */
    private const LOOSE_SECTION_TITLE = 'مستندات عامة';

    /** @return array<string, mixed> */
    public function execute(string $audience): array
    {
        $docs = Doc::query()
            ->visibleTo($audience)
            ->with('tags')
            ->orderBy('order')
            ->orderBy('id')
            ->get();

        $bySection = $docs->groupBy('section_id');

        $sections = DocSection::query()
            // An unpublished section hides its documents from the sidebar. They
            // stay reachable by direct link, which is what "hidden" should mean
            // for documentation the admin may still be sharing manually.
            ->when($audience !== DocAudience::ADMIN, fn ($query) => $query->where('is_published', true))
            ->orderBy('order')
            ->orderBy('id')
            ->get();

        $payload = [];

        foreach ($sections as $section) {
            $sectionDocs = $bySection->get($section->id);

            // A section with nothing readable inside it is not shown at all —
            // that is why sections carry no audience flags of their own.
            if (blank($sectionDocs)) {
                continue;
            }

            $payload[] = [
                'id' => $section->id,
                'title_ar' => $section->title_ar,
                'slug' => $section->slug,
                'icon' => $section->icon,
                'order' => $section->order,
                'docs' => DocSummaryResource::collection($sectionDocs)->resolve(),
            ];
        }

        $loose = $bySection->get(null);

        if (filled($loose)) {
            $payload[] = [
                'id' => null,
                'title_ar' => self::LOOSE_SECTION_TITLE,
                'slug' => null,
                'icon' => 'FileText',
                'order' => 9999,
                'docs' => DocSummaryResource::collection($loose)->resolve(),
            ];
        }

        // Only tags that appear on a readable document, so a filter chip can
        // never return an empty list.
        $tags = $docs->pluck('tags')->flatten()->unique('id')->sortBy('order')->values();

        return [
            'sections' => $payload,
            'tags' => DocTagResource::collection($tags)->resolve(),
        ];
    }
}
