<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class CategoryResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'              => $this->id,
            'name_ar'         => $this->name_ar,
            'name_en'         => $this->name_en,
            'description_ar'  => $this->description_ar,
            'description_en'  => $this->description_en,
            'color'           => $this->color,
            'weight'          => $this->weight,
            'order'           => $this->order,
            // Scoped to one assessment when listed under it, global otherwise.
            'questions_count'    => $this->when(isset($this->questions_count), $this->questions_count),
            'career_paths_count' => $this->when(isset($this->career_paths_count), $this->career_paths_count),
            'levels_count'       => $this->when(isset($this->levels_count), $this->levels_count),
            // The assessments testing this domain (a domain has no single owner).
            'assessments'     => $this->whenLoaded('assessments', fn () => $this->assessments->map(fn ($a) => [
                'id'       => $a->id,
                'title_ar' => $a->title_ar,
            ])),
            'created_at'      => $this->created_at?->toISOString(),
        ];
    }
}
