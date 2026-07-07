<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class StoreOptionRequest extends FormRequest
{
    public function authorize(): bool { return true; }

    public function rules(): array
    {
        return [
            'text_ar' => 'required|string|max:255',
            'text_en' => 'nullable|string|max:255',
            'weight'  => 'required|integer|min:0|max:10',
            'type'    => 'required|in:positive,negative',
            'order'   => 'sometimes|integer|min:0',
        ];
    }
}
