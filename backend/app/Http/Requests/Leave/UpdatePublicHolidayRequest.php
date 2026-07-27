<?php

namespace App\Http\Requests\Leave;

use App\Http\Requests\BaseFormRequest;
use App\Models\PublicHoliday;
use Illuminate\Validation\Rule;

class UpdatePublicHolidayRequest extends BaseFormRequest
{
    public function authorize(): bool
    {
        $holiday = $this->route('publicHoliday');

        return $holiday instanceof PublicHoliday
            && ($this->user()?->can('update', $holiday) ?? false);
    }

    public function rules(): array
    {
        /** @var PublicHoliday $holiday */
        $holiday = $this->route('publicHoliday');

        return [
            'name' => ['sometimes', 'string', 'max:128'],
            'name_ar' => ['sometimes', 'nullable', 'string', 'max:128'],
            'date' => ['sometimes', 'date_format:Y-m-d', Rule::unique('public_holidays', 'date')->ignore($holiday->id)],
            'notes' => ['sometimes', 'nullable', 'string', 'max:2000'],
        ];
    }
}
