<?php

namespace App\Http\Requests\Country;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateCountryRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('update', $this->route('country')) ?? false;
    }

    public function rules(): array
    {
        $countryId = $this->route('country')?->id;

        return [
            'name_en' => ['sometimes', 'required', 'string', 'max:100'],
            'name_ar' => ['sometimes', 'nullable', 'string', 'max:100'],
            'code' => [
                'sometimes', 'required', 'string', 'max:8',
                Rule::unique('countries', 'code')->ignore($countryId),
            ],
            'is_active' => ['sometimes', 'boolean'],
            'sort_order' => ['sometimes', 'integer', 'min:0', 'max:65535'],
        ];
    }
}
