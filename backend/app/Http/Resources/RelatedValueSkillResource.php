<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class RelatedValueSkillResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'          => $this->id,
            'category_id' => $this->category_id,
            'skill_id'    => $this->skill_id,
            'title'       => $this->title,
            'icon'        => $this->icon,
            'type'        => $this->type,
            'order'       => $this->order,
            'category'    => $this->whenLoaded('category', fn () => [
                'id'      => $this->category->id,
                'name_ar' => $this->category->name_ar,
            ]),
            'skill'       => $this->whenLoaded('skill', fn () => [
                'id'      => $this->skill->id,
                'name_ar' => $this->skill->name_ar,
            ]),
            'created_at'  => $this->created_at?->toISOString(),
        ];
    }
}
