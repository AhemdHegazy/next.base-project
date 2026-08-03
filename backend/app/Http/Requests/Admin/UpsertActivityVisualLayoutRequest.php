<?php

namespace App\Http\Requests\Admin;

use App\Http\Requests\BaseFormRequest;

class UpsertActivityVisualLayoutRequest extends BaseFormRequest
{
    protected function prepareForValidation(): void
    {
        if (is_string($this->input('layout'))) {
            $decoded = json_decode($this->input('layout'), true);
            if (is_array($decoded)) {
                $this->merge(['layout' => $decoded]);
            }
        }
    }

    public function rules(): array
    {
        return [
            'layout' => 'required|array',
        ];
    }
}
