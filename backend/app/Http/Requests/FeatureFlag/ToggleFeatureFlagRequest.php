<?php

namespace App\Http\Requests\FeatureFlag;

use Illuminate\Foundation\Http\FormRequest;

class ToggleFeatureFlagRequest extends FormRequest
{
    public function authorize(): bool
    {
        // Route is already gated by `role:admin` middleware. This is a
        // belt-and-braces double-check that survives if the route is
        // ever moved.
        return $this->user()?->isAdmin() ?? false;
    }

    public function rules(): array
    {
        return [
            'is_enabled' => ['required', 'boolean'],
        ];
    }
}
