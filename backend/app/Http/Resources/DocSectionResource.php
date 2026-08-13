<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class DocSectionResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'title_ar' => $this->title_ar,
            'slug' => $this->slug,
            'icon' => $this->icon,
            'order' => $this->order,
            'is_published' => (bool) $this->is_published,
            'docs_count' => $this->whenCounted('docs'),
            'docs' => DocSummaryResource::collection($this->whenLoaded('docs')),
        ];
    }
}
