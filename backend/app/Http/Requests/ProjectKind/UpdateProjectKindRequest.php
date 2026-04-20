<?php

namespace App\Http\Requests\ProjectKind;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateProjectKindRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('update', $this->route('project_kind')) ?? false;
    }

    public function rules(): array
    {
        $projectKindId = $this->route('project_kind')?->id;

        return [
            'code' => [
                'sometimes',
                'required',
                'string',
                'max:8',
                Rule::unique('project_kinds', 'code')->ignore($projectKindId),
            ],
            'name' => ['sometimes', 'required', 'string', 'max:64'],
            'name_ar' => ['sometimes', 'nullable', 'string', 'max:64'],
            'is_active' => ['sometimes', 'boolean'],
            'sort_order' => ['sometimes', 'integer', 'min:0', 'max:65535'],
        ];
    }
}
