<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;

class UpdateUserRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $userId = $this->route('user')?->id;

        return [
            'name'          => 'sometimes|string|max:200',
            'email'         => ['sometimes', 'email', Rule::unique('users', 'email')->ignore($userId)],
            'password'      => ['sometimes', Password::min(8)],
            'phone'         => 'nullable|string|max:20',
            'address'       => 'nullable|string|max:500',
            'area_id'       => 'sometimes|exists:areas,id',
            'department_id' => 'nullable|exists:departments,id',
            'school_id'     => 'nullable|exists:schools,id',
        ];
    }
}
