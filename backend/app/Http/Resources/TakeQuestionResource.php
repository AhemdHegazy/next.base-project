<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class TakeQuestionResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'      => $this->id,
            'text_ar' => $this->text_ar,
            'text_en' => $this->text_en,
            'type'    => $this->type,
            'points'  => $this->points,
            'options' => TakeOptionResource::collection($this->resource->resolvedTakeOptions()),
        ];
    }
}
