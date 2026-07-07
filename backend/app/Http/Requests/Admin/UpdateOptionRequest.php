<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class UpdateOptionRequest extends FormRequest
{
    public function authorize(): bool { return true; }

    public function rules(): array
    {
        return [
            'text_ar' => 'sometimes|string|max:255',
            'text_en' => 'sometimes|nullable|string|max:255',
            'weight'  => 'sometimes|integer|min:0|max:10',
            'type'    => 'sometimes|in:positive,negative',
            'order'   => 'sometimes|integer|min:0',
        ];
    }
}
