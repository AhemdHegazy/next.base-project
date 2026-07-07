<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rules\Password;

class StoreUserRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'name'          => 'required|string|max:200',
            'email'         => 'required|email|unique:users,email',
            'password'      => ['required', Password::min(8)],
            'role'          => 'required|in:admin,manager,teacher,student',
            'phone'         => 'nullable|string|max:20',
            'address'       => 'required_if:role,teacher|required_if:role,student|nullable|string|max:500',
            'area_id'       => 'required_unless:role,admin|nullable|exists:areas,id',
            'department_id' => 'required_if:role,teacher|required_if:role,student|nullable|exists:departments,id',
            'school_id'     => 'required_if:role,teacher|required_if:role,student|nullable|exists:schools,id',
        ];
    }
}
