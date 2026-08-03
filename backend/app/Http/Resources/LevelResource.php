<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class LevelResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'             => $this->id,
            'name_ar'        => $this->name_ar,
            'name_en'        => $this->name_en,
            'description_ar' => $this->description_ar,
            'description_en' => $this->description_en,
            'min_score'      => $this->min_score,
            'max_score'      => $this->max_score,
            'color'          => $this->color,
            'order'          => $this->order,
            'assessment_id'  => $this->assessment_id,
            'category_id'    => $this->category_id,
            'skill_id'       => $this->skill_id,
            'type'           => $this->type,
            'assessment'     => $this->whenLoaded('assessment', fn() => ['id' => $this->assessment->id, 'title_ar' => $this->assessment->title_ar]),
            'category'       => $this->whenLoaded('category', fn() => ['id' => $this->category->id, 'name_ar' => $this->category->name_ar]),
            'skill'          => $this->whenLoaded('skill', fn() => ['id' => $this->skill->id, 'name_ar' => $this->skill->name_ar]),
            'created_at'     => $this->created_at?->toISOString(),
        ];
    }
}
