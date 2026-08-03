<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AssessmentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'               => $this->id,
            'title_ar'         => $this->title_ar,
            'title_en'         => $this->title_en,
            'description_ar'   => $this->description_ar,
            'description_en'   => $this->description_en,
            'slug'             => $this->slug,
            'duration_minutes' => $this->duration_minutes,
            'pass_score'       => $this->pass_score,
            'is_active'        => $this->is_active,
            'categories_count' => $this->when(isset($this->categories_count), $this->categories_count),
            'assigns_count'    => $this->when(isset($this->assigns_count), $this->assigns_count),
            'levels_count'     => $this->when(isset($this->levels_count), $this->levels_count),
            'categories'       => $this->whenLoaded('categories', fn () => CategoryResource::collection($this->categories)),
            'created_at'       => $this->created_at?->toISOString(),
        ];
    }
}
