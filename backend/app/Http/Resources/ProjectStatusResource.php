<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ProjectStatusResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'          => $this->id,
            'name'        => $this->name,
            'color'       => $this->color,
            'order'       => $this->order,
            'is_default'  => $this->is_default,
            'is_terminal' => $this->is_terminal,
            'created_at'  => $this->created_at?->toIso8601String(),
        ];
    }
}
