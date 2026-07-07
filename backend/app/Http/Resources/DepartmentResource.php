<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class DepartmentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'           => $this->id,
            'name_ar'      => $this->name_ar,
            'name_en'      => $this->name_en,
            'area'         => $this->whenLoaded('area', fn () => new AreaResource($this->area)),
            'area_id'      => $this->area_id,
            'is_active'      => $this->is_active,
            'schools_count'  => $this->when(isset($this->schools_count), $this->schools_count),
            'managers_count' => $this->when(isset($this->managers_count), $this->managers_count),
            'teachers_count' => $this->when(isset($this->teachers_count), $this->teachers_count),
            'students_count' => $this->when(isset($this->students_count), $this->students_count),
            'created_at'     => $this->created_at?->toISOString(),
        ];
    }
}
