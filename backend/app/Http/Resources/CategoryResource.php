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
            'assessment_id'   => $this->assessment_id,
            'name_ar'         => $this->name_ar,
            'name_en'         => $this->name_en,
            'description_ar'  => $this->description_ar,
            'description_en'  => $this->description_en,
            'weight'          => $this->weight,
            'order'           => $this->order,
            'questions_count' => $this->when(isset($this->questions_count), $this->questions_count),
            'assessment'      => $this->whenLoaded('assessment', fn () => [
                'id'       => $this->assessment->id,
                'title_ar' => $this->assessment->title_ar,
                'title_en' => $this->assessment->title_en,
            ]),
            'created_at'      => $this->created_at?->toISOString(),
        ];
    }
}
