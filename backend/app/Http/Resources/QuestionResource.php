<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class QuestionResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'               => $this->id,
            'category_id'      => $this->category_id,
            'skill_id'         => $this->skill_id,
            'level_id'         => $this->level_id,
            'text_ar'          => $this->text_ar,
            'text_en'          => $this->text_en,
            'explanation_ar'   => $this->explanation_ar,
            'explanation_en'   => $this->explanation_en,
            'type'             => $this->type,
            'points'           => $this->points,
            'order'            => $this->order,
            'is_active'        => $this->is_active,
            'options'          => $this->whenLoaded('options', fn () => OptionResource::collection($this->options)),
            'skill'            => $this->whenLoaded('skill', fn () => new SkillResource($this->skill)),
            'level'            => $this->whenLoaded('level', fn () => new LevelResource($this->level)),
            'effective_options' => $this->when(
                $this->relationLoaded('options') || $this->relationLoaded('category'),
                function () {
                    if ($this->relationLoaded('options') && $this->options->isNotEmpty()) {
                        return ['source' => 'question', 'items' => OptionResource::collection($this->options)];
                    }
                    $cat = $this->relationLoaded('category') ? $this->category : null;
                    if ($cat && $cat->relationLoaded('options') && $cat->options->isNotEmpty()) {
                        return ['source' => 'category', 'items' => OptionResource::collection($cat->options)];
                    }
                    $assessment = $cat?->relationLoaded('assessment') ? $cat->assessment : null;
                    if ($assessment && $assessment->relationLoaded('options') && $assessment->options->isNotEmpty()) {
                        return ['source' => 'assessment', 'items' => OptionResource::collection($assessment->options)];
                    }
                    return ['source' => null, 'items' => []];
                }
            ),
            'created_at'       => $this->created_at?->toISOString(),
        ];
    }
}
