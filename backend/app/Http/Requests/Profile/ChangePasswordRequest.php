<?php

namespace App\Http\Requests\Profile;

use App\Http\Requests\BaseFormRequest;

/**
 * Authenticated "change my password" — verifies the current password
 * before setting a new one. This is the logged-in flow; the
 * unauthenticated OTP reset lives in AuthController::resetPassword.
 *
 * The current password itself is checked against the hash in
 * ProfileService (not a validation rule) so we can return a precise,
 * field-scoped 422 the frontend maps onto the `current_password` input.
 */
class ChangePasswordRequest extends BaseFormRequest
{
    public function rules(): array
    {
        return [
            'current_password' => ['required', 'string'],
            'password' => [
                'required',
                'string',
                'min:8',
                'max:128',
                'confirmed',
                'different:current_password',
            ],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'password.different' => 'Your new password must be different from your current password.',
            'password.confirmed' => 'The new password confirmation does not match.',
        ];
    }
}
