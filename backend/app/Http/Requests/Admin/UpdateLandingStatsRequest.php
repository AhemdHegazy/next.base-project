<?php

namespace App\Http\Requests\Admin;

use App\Models\LandingStat;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateLandingStatsRequest extends FormRequest
{
    public function authorize(): bool { return true; }

    public function rules(): array
    {
        return [
            'stats'               => 'required|array|min:1',
            'stats.*.id'          => 'required|integer|exists:landing_stats,id',
            'stats.*.label_ar'    => 'required|string|max:255',
            'stats.*.label_en'    => 'nullable|string|max:255',
            'stats.*.value'       => 'required|integer|min:0|max:4294967295',
            'stats.*.auto_source' => ['nullable', Rule::in(LandingStat::AUTO_SOURCES)],
            'stats.*.icon_key'    => ['required', Rule::in(LandingStat::ICONS)],
            'stats.*.color'       => ['required', 'string', 'regex:/^#[0-9a-fA-F]{6}$/'],
            'stats.*.order'       => 'nullable|integer|min:0|max:65535',
            'stats.*.is_active'   => 'sometimes|boolean',
        ];
    }

    public function attributes(): array
    {
        return [
            'stats.*.label_ar' => 'التسمية بالعربية',
            'stats.*.value'    => 'القيمة',
            'stats.*.icon_key' => 'الأيقونة',
            'stats.*.color'    => 'اللون',
        ];
    }
}
