<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class UpdateGuestPageRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'title_ar'       => 'nullable|string|max:255',
            'description_ar' => 'nullable|string|max:5000',
            'image'          => 'sometimes|file|mimes:png,jpg,jpeg,webp|max:5120',
            'remove_image'   => 'sometimes|boolean',
        ];
    }

    public function attributes(): array
    {
        return [
            'title_ar'       => 'العنوان',
            'description_ar' => 'الوصف',
            'image'          => 'الصورة',
        ];
    }
}
