<?php

namespace App\Http\Requests\ProjectStatus;

use App\Models\ProjectStatus;
use Illuminate\Foundation\Http\FormRequest;

class StoreProjectStatusRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', ProjectStatus::class) ?? false;
    }

    public function rules(): array
    {
        return [
            'name'        => ['required', 'string', 'max:100'],
            'color'       => ['required', 'string', 'regex:/^#[0-9a-fA-F]{6}$/'],
            'order'       => ['nullable', 'integer', 'min:0'],
            'is_default'  => ['nullable', 'boolean'],
            'is_terminal' => ['nullable', 'boolean'],
        ];
    }
}
