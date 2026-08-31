<?php

namespace App\Http\Resources;

use App\Services\AccessService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Shapes the authenticated user for /auth/me and anywhere else we hand
 * a User to the frontend.
 *
 * Crucially this exposes the linked `employee` record (id + code +
 * display name) so the UI can answer "is this row mine?" — e.g. to
 * highlight tasks where the current manager holds a RACI role. The
 * employee relation is only serialised when eager-loaded.
 */
class UserResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id'          => $this->id,
            'name'        => $this->name,
            'email'       => $this->email,
            'role'        => $this->role,
            'is_primary'  => (bool) $this->is_primary,
            'permissions' => app(AccessService::class)->permissionsFor($this->resource),
            'phone'       => $this->phone,
            'avatar_url'  => $this->avatar_url ?? null,
            'employee_id' => $this->whenLoaded('employee', fn () => $this->employee?->id),
            'employee'    => $this->whenLoaded('employee', function () {
                if (! $this->employee) {
                    return null;
                }

                return [
                    'id'            => $this->employee->id,
                    'employee_code' => $this->employee->employee_code,
                    'display_name'  => $this->employee->display_name,
                ];
            }),
            'created_at'  => $this->created_at?->toIso8601String(),
            'updated_at'  => $this->updated_at?->toIso8601String(),
        ];
    }
}
