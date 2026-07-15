<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class UpdateReportLinkRequest extends FormRequest
{
    public function authorize(): bool { return true; }

    public function rules(): array
    {
        return [
            'title'       => 'sometimes|required|string|max:255',
            'link'        => 'sometimes|required|string|url|max:2048',
            'description' => 'nullable|string',
            'is_active'   => 'boolean',
        ];
    }
}
