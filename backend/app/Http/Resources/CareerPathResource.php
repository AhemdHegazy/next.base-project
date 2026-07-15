<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class CareerPathResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'          => $this->id,
            'category_id' => $this->category_id,
            'name'        => $this->name,
            'icon'        => $this->icon,
            'type'        => $this->type,
            'order'       => $this->order,
            'category'    => $this->whenLoaded('category', fn () => [
                'id'      => $this->category->id,
                'name_ar' => $this->category->name_ar,
            ]),
            'created_at'  => $this->created_at?->toISOString(),
        ];
    }
}
