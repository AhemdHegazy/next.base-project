<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AssignResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'              => $this->id,
            'assessment_id'   => $this->assessment_id,
            'assignable_type' => $this->assignable_type,
            'assignable_id'   => $this->assignable_id,
            'assigned_by'     => $this->assigned_by,
            'starts_at'       => $this->starts_at?->toISOString(),
            'ends_at'         => $this->ends_at?->toISOString(),
            'is_active'       => $this->is_active,
            'assessment'      => $this->whenLoaded('assessment', fn () => $this->assessment ? [
                'id' => $this->assessment->id, 'title_ar' => $this->assessment->title_ar, 'title_en' => $this->assessment->title_en,
            ] : null),
            'assignable'      => $this->whenLoaded('assignable', fn () => $this->assignable ? [
                'id' => $this->assignable->id, 'name_ar' => $this->assignable->name_ar, 'name_en' => $this->assignable->name_en,
            ] : null),
            'assigned_by_user' => $this->whenLoaded('assignedBy', fn () => $this->assignedBy ? [
                'id' => $this->assignedBy->id, 'name' => $this->assignedBy->name,
            ] : null),
            'created_at'      => $this->created_at?->toISOString(),
        ];
    }
}
