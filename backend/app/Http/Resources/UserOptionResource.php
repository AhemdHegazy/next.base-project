<?php

namespace App\Http\Resources;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Minimal user shape for picker dropdowns.
 *
 * Name + email + role is everything the accountant dropdown renders.
 * `employee_id` is included (nullable) so leave allocation can map a
 * login to its HR row when one exists. The full admin user payload
 * (phone, avatar, suspension state) stays behind `/admin/users`.
 *
 * @mixin User
 */
class UserOptionResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'email' => $this->email,
            'role' => $this->role,
            // Leave allocation is still stored on employees.id. Null when
            // this login has no HR row yet (typical for accountants).
            'employee_id' => $this->employee?->id,
        ];
    }
}
