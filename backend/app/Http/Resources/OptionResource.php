<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class OptionResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'            => $this->id,
            'assessment_id' => $this->assessment_id,
            'category_id'   => $this->category_id,
            'question_id'   => $this->question_id,
            'text_ar'       => $this->text_ar,
            'text_en'       => $this->text_en,
            'weight'        => $this->weight,
            'type'          => $this->type,
            'order'         => $this->order,
        ];
    }
}
