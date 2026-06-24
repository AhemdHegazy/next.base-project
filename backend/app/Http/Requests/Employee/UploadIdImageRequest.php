<?php

namespace App\Http\Requests\Employee;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Validates a national-ID card image upload (FEAT-001). `side` picks the
 * front/back column; the file rules mirror the avatar upload. Authorization
 * is the admin-only `update` Employee ability (HR manages ID images).
 */
class UploadIdImageRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('update', $this->route('employee')) ?? false;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'side' => ['required', 'in:front,back'],
            'image' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:4096'],
        ];
    }
}
