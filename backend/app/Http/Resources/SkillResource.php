<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class SkillResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'             => $this->id,
            'name_ar'        => $this->name_ar,
            'name_en'        => $this->name_en,
            'description_ar' => $this->description_ar,
            'description_en' => $this->description_en,
            'slug'           => $this->slug,
            'icon'           => $this->icon,
            'color'          => $this->color,
            'questions_count' => $this->when(isset($this->questions_count), $this->questions_count),
            'created_at'     => $this->created_at?->toISOString(),
        ];
    }
}
