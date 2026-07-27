<?php

namespace App\Http\Resources;

use App\Models\Employee;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Minimal employee shape for picker dropdowns.
 *
 * `EmployeeResource` carries the full HR record — phone, address,
 * national id, ID-card image urls, and (for admins) compensation. The
 * project form only ever renders a name and a code, so the option
 * endpoint returns this instead: enough to label and submit a choice,
 * nothing that widens who can read an employee's personal data.
 *
 * @mixin Employee
 */
class EmployeeOptionResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'employee_code' => $this->employee_code,
            'display_name' => $this->display_name,
            'full_name_en' => $this->full_name_en,
            'full_name_ar' => $this->full_name_ar,
            'status' => $this->status?->value,
            'role' => $this->whenLoaded('user', fn () => $this->user?->role),
        ];
    }
}
