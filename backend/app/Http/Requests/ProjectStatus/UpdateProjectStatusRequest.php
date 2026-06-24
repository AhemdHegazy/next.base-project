<?php

namespace App\Http\Requests\ProjectStatus;

use Illuminate\Foundation\Http\FormRequest;

class UpdateProjectStatusRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('update', $this->route('projectStatus')) ?? false;
    }

    public function rules(): array
    {
        return [
            'name'        => ['sometimes', 'required', 'string', 'max:100'],
            'color'       => ['sometimes', 'required', 'string', 'regex:/^#[0-9a-fA-F]{6}$/'],
            'order'       => ['sometimes', 'nullable', 'integer', 'min:0'],
            'is_default'  => ['sometimes', 'nullable', 'boolean'],
            'is_terminal' => ['sometimes', 'nullable', 'boolean'],
        ];
    }
}
