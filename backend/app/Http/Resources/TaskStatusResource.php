<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class TaskStatusResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'                    => $this->id,
            'name'                  => $this->name,
            'color'                 => $this->color,
            'order'                 => $this->order,
            'is_default'            => $this->is_default,
            'is_terminal'           => $this->is_terminal,
            'shows_overdue_badge'   => (bool) $this->shows_overdue_badge,
            'requires_responsible'  => (bool) $this->requires_responsible,
            'requires_accountable'  => (bool) $this->requires_accountable,
            'requires_consulted'    => (bool) $this->requires_consulted,
            'requires_informed'     => (bool) $this->requires_informed,
            'requires_due_date'     => (bool) $this->requires_due_date,
            'created_at'            => $this->created_at?->toIso8601String(),
        ];
    }
}
