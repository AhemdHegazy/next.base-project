<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class LandingStatResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'          => $this->id,
            'key'         => $this->key,
            'label_ar'    => $this->label_ar,
            'label_en'    => $this->label_en,
            'value'       => $this->value,
            'auto_source' => $this->auto_source,
            'icon_key'    => $this->icon_key,
            'color'       => $this->color,
            'order'       => $this->order,
            'is_active'   => $this->is_active,
        ];
    }
}
