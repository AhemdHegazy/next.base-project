<?php

namespace App\Http\Requests;

class VerifyOtpRequest extends BaseFormRequest
{
    public function rules(): array
    {
        return [
            'email' => 'required|email',
            'otp' => 'required|string|size:6|regex:/^[0-9]{6}$/',
        ];
    }

    public function messages(): array
    {
        return [
            'email.required' => 'Email is required.',
            'email.email' => 'Please provide a valid email address.',
            'otp.required' => 'OTP code is required.',
            'otp.size' => 'OTP code must be 6 digits.',
            'otp.regex' => 'OTP code must contain only numbers.',
        ];
    }
}
