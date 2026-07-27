<?php

namespace App\Http\Requests\Leave;

use App\Http\Requests\BaseFormRequest;
use App\Models\PublicHoliday;

class StorePublicHolidayRequest extends BaseFormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', PublicHoliday::class) ?? false;
    }

    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:128'],
            'name_ar' => ['sometimes', 'nullable', 'string', 'max:128'],
            'date' => ['required', 'date_format:Y-m-d', 'unique:public_holidays,date'],
            'notes' => ['sometimes', 'nullable', 'string', 'max:2000'],
        ];
    }
}
