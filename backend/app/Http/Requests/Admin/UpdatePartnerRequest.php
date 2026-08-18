<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class UpdatePartnerRequest extends FormRequest
{
    public function authorize(): bool { return true; }

    public function rules(): array
    {
        return [
            'name_ar'   => 'sometimes|required|string|max:255',
            'name_en'   => 'nullable|string|max:255',
            // Optional on update — omitting it keeps the current logo.
            'logo'      => 'sometimes|file|mimes:png,jpg,jpeg,webp|max:2048',
            'url'       => 'nullable|url|max:255',
            'order'     => 'sometimes|nullable|integer|min:0|max:65535',
            'is_active' => 'sometimes|boolean',
        ];
    }

    public function attributes(): array
    {
        return [
            'name_ar' => 'اسم الشريك',
            'logo'    => 'الشعار',
            'url'     => 'الرابط',
        ];
    }
}
