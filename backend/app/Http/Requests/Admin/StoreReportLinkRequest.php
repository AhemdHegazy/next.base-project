<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class StoreReportLinkRequest extends FormRequest
{
    public function authorize(): bool { return true; }

    public function rules(): array
    {
        return [
            'title'       => 'required|string|max:255',
            'link'        => 'required|string|url|max:2048',
            'description' => 'nullable|string',
            'is_active'   => 'boolean',
        ];
    }
}
