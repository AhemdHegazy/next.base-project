<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class StorePartnerRequest extends FormRequest
{
    public function authorize(): bool { return true; }

    public function rules(): array
    {
        return [
            'name_ar'   => 'required|string|max:255',
            'name_en'   => 'nullable|string|max:255',
            // SVG is deliberately excluded: it is served from our own origin
            // under /storage and can carry inline script.
            'logo'      => 'required|file|mimes:png,jpg,jpeg,webp|max:2048',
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
