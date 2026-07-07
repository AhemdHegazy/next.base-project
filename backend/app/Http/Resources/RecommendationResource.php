<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class RecommendationResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'            => $this->id,
            'assessment_id' => $this->assessment_id,
            'category_id'   => $this->category_id,
            'skill_id'      => $this->skill_id,
            'level_id'      => $this->level_id,
            'title_ar'      => $this->title_ar,
            'title_en'      => $this->title_en,
            'body_ar'       => $this->body_ar,
            'body_en'       => $this->body_en,
            'min_score'     => $this->min_score,
            'max_score'     => $this->max_score,
            'type'          => $this->type,
            'is_active'     => $this->is_active,
            'assessment'    => $this->whenLoaded('assessment', fn () => $this->assessment ? [
                'id' => $this->assessment->id, 'title_ar' => $this->assessment->title_ar, 'title_en' => $this->assessment->title_en,
            ] : null),
            'category'      => $this->whenLoaded('category', fn () => $this->category ? [
                'id' => $this->category->id, 'name_ar' => $this->category->name_ar, 'name_en' => $this->category->name_en,
            ] : null),
            'skill'         => $this->whenLoaded('skill', fn () => $this->skill ? new SkillResource($this->skill) : null),
            'level'         => $this->whenLoaded('level', fn () => $this->level ? new LevelResource($this->level) : null),
            'created_at'    => $this->created_at?->toISOString(),
        ];
    }
}
