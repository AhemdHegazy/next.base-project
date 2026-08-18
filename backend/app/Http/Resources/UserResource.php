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
            // Public student join URL uses this; only teachers ever have one.
            'invite_code'   => $this->role === 'teacher' ? $this->invite_code : null,
            'phone'         => $this->phone,
            'address'       => $this->address,
            'is_active'     => $this->is_active,
            'area_id'       => $this->area_id,
            'department_id' => $this->department_id,
            'school_id'     => $this->school_id,
            'area'          => $this->whenLoaded('area', fn () => new AreaResource($this->area)),
            'department'    => $this->whenLoaded('department', fn () => new DepartmentResource($this->department)),
            'school'        => $this->whenLoaded('school', fn () => new SchoolResource($this->school)),
            'passport'      => $this->whenLoaded('passportRecord', fn () => $this->passportRecord
                ? new PassportSummaryResource($this->passportRecord)
                : null),
            // Only the manager students list loads this; `whenLoaded` keeps it off every
            // other payload. Emitted flat so the key survives a snake_case-free resource.
            'teacher_assignment' => $this->whenLoaded('teacherAssignment', fn () => $this->teacherAssignment?->teacher
                ? ['teacher' => [
                    'id'   => $this->teacherAssignment->teacher->id,
                    'name' => $this->teacherAssignment->teacher->name,
                ]]
                : null),
            'created_at'    => $this->created_at?->toISOString(),
            'students_count' => $this->students_count ?? null,
            'teachers_count' => $this->teachers_count ?? null,
        ];
    }
}
