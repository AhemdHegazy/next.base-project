<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class DocResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'slug' => $this->slug,
            'section_id' => $this->section_id,
            'title_ar' => $this->title_ar,
            'summary_ar' => $this->summary_ar,
            // `blocks_json` is the column; `blocks` is the wire name the editor
            // and the renderer both speak.
            'blocks' => $this->blocks_json ?? [],
            'schema_version' => $this->schema_version,
            'order' => $this->order,
            'is_published' => (bool) $this->is_published,
            'visible_to_public' => (bool) $this->visible_to_public,
            'visible_to_students' => (bool) $this->visible_to_students,
            'visible_to_teachers' => (bool) $this->visible_to_teachers,
            'visible_to_managers' => (bool) $this->visible_to_managers,
            'section' => new DocSectionResource($this->whenLoaded('section')),
            'tags' => DocTagResource::collection($this->whenLoaded('tags')),
            'updated_at' => $this->updated_at,
        ];
    }
}
