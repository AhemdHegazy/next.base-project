<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rules\Password;

class SetUserPasswordRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;   // route middleware already enforces role:admin
    }

    public function rules(): array
    {
        return [
            'password' => ['required', 'confirmed', Password::min(8)],
            'notify'   => ['sometimes', 'boolean'],
        ];
    }
}
