<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class SchoolResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'            => $this->id,
            'name_ar'       => $this->name_ar,
            'name_en'       => $this->name_en,
            'address'       => $this->address,
            'area_id'       => $this->area_id,
            'department_id' => $this->department_id,
            'area'          => $this->whenLoaded('area', fn () => new AreaResource($this->area)),
            'department'    => $this->whenLoaded('department', fn () => new DepartmentResource($this->department)),
            'created_at'    => $this->created_at?->toISOString(),
        ];
    }
}
