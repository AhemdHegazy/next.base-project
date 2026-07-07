<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class UserResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'            => $this->id,
            'name'          => $this->name,
            'email'         => $this->email,
            'role'          => $this->role,
            'phone'         => $this->phone,
            'address'       => $this->address,
            'is_active'     => $this->is_active,
            'area_id'       => $this->area_id,
            'department_id' => $this->department_id,
            'school_id'     => $this->school_id,
            'area'          => $this->whenLoaded('area', fn () => new AreaResource($this->area)),
            'department'    => $this->whenLoaded('department', fn () => new DepartmentResource($this->department)),
            'school'        => $this->whenLoaded('school', fn () => new SchoolResource($this->school)),
            'created_at'    => $this->created_at?->toISOString(),
            'students_count' => $this->students_count ?? null,
            'teachers_count' => $this->teachers_count ?? null,
        ];
    }
}
