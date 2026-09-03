<?php

namespace App\Http\Requests\Profile;

use App\Http\Requests\BaseFormRequest;
use Illuminate\Validation\Rule;

/**
 * Self-service profile update — the authenticated user editing their OWN
 * account (any role: admin, manager, user, accountant).
 *
 * Only personal / contact fields are writable here. Employment fields
 * (role, department, position, salary, status, employee_code,
 * national_id, hire_date) are deliberately absent — they stay
 * admin-managed per the role matrix in specs/README.md. Anything not in
 * this rule set is dropped by `validated()` before it reaches the DB.
 *
 * The `full_name_*` and `address` keys only take effect when the caller
 * has a linked employee record; `ProfileService` ignores them otherwise.
 */
class UpdateProfileRequest extends BaseFormRequest
{
    public function rules(): array
    {
        $userId = $this->user()->id;

        return [
            // ---- Identity / login — live on `users`, every role has them ----
            'name'  => ['sometimes', 'string', 'max:255'],
            'email' => [
                'sometimes',
                'email',
                'max:255',
                Rule::unique('users', 'email')->ignore($userId)->whereNull('deleted_at'),
            ],
            'phone' => [
                'sometimes',
                'nullable',
                'string',
                'max:20',
                'regex:/^\+[1-9]\d{1,14}$/',
                Rule::unique('users', 'phone')->ignore($userId)->whereNull('deleted_at'),
            ],

            // ---- HR profile — only applied when an employee record exists ----
            'full_name_en' => ['sometimes', 'string', 'max:255'],
            'full_name_ar' => ['sometimes', 'string', 'max:255'],
            'address'      => ['sometimes', 'nullable', 'string', 'max:1000'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'phone.regex' => 'Enter the phone in international format, e.g. +201000000000.',
        ];
    }
}
