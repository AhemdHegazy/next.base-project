<?php

namespace App\Http\Requests\Admin;

use App\Http\Requests\Admin\Concerns\ChecksRelatedValueDomain;
use Illuminate\Contracts\Validation\Validator;
use Illuminate\Foundation\Http\FormRequest;

class StoreRelatedValueSkillRequest extends FormRequest
{
    use ChecksRelatedValueDomain;

    public function authorize(): bool { return true; }

    public function rules(): array
    {
        return [
            'category_id' => 'required|exists:categories,id',
            'skill_id'    => 'nullable|exists:skills,id',
            'title'       => 'required|string|max:255',
            'icon'        => 'nullable|string|max:100',
            'type'        => 'required|string|max:100',
            'order'       => 'sometimes|integer|min:0',
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(fn (Validator $validator) => $this->failWhenSkillIsOutsideDomain(
            $validator,
            $this->filled('category_id') ? (int) $this->input('category_id') : null,
            $this->filled('skill_id') ? (int) $this->input('skill_id') : null,
        ));
    }
}
