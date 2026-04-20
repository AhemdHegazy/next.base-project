<?php

namespace App\Http\Requests\WorkRule;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Validates the request body for `PUT /api/v1/admin/work-rules`.
 *
 * All fields `sometimes` so the admin page can patch a single value
 * without having to resubmit the whole row. Ranges are chosen to let
 * HR cover real-world contracts (6h–24h days, 1–31 day months) while
 * still catching typos and obviously wrong values.
 */
class UpdateWorkRuleRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->hasRole('admin') ?? false;
    }

    public function rules(): array
    {
        return [
            'standard_hours_per_day' => ['sometimes', 'numeric', 'min:1', 'max:24'],
            'standard_working_days_per_month' => ['sometimes', 'integer', 'min:1', 'max:31'],
            // Egyptian labor law tops out around 2x for holiday OT; anything
            // above 5x is almost certainly a typo.
            'overtime_multiplier' => ['sometimes', 'numeric', 'min:1', 'max:5'],
        ];
    }
}
