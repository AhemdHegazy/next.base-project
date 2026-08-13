<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A document without its blocks — for sidebars, search results, and cards.
 *
 * Keeping blocks out matters: the index ships every document the reader may
 * see, and a full guide's blocks would make that payload large for no benefit.
 */
class DocSummaryResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'slug' => $this->slug,
            'title_ar' => $this->title_ar,
            'summary_ar' => $this->summary_ar,
            'section_id' => $this->section_id,
            'order' => $this->order,
            'tags' => DocTagResource::collection($this->whenLoaded('tags')),
        ];
    }
}
