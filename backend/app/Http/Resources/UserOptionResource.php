<?php

namespace App\Http\Resources;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Minimal user shape for picker dropdowns.
 *
 * Name + email is everything the accountant dropdown renders. The full
 * admin user payload (phone, avatar, suspension state, linked employee)
 * stays behind `/admin/users`, which is admin-only.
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
        ];
    }
}
