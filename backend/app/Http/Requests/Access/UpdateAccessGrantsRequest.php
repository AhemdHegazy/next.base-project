<?php

namespace App\Http\Requests\Access;

use App\Enums\AccessPermission;
use Illuminate\Foundation\Http\FormRequest;

class UpdateAccessGrantsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->isPrimary() ?? false;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'user_ids' => ['present', 'array'],
            'user_ids.*' => ['uuid', 'exists:users,id'],
        ];
    }

    public function permission(): AccessPermission
    {
        $key = (string) $this->route('permission');
        $permission = AccessPermission::tryFrom($key);

        if (! $permission) {
            abort(404, 'Unknown permission.');
        }

        return $permission;
    }
}
