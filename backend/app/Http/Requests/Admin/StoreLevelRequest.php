<?php

namespace App\Http\Requests\Admin;

use App\Models\Level;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class StoreLevelRequest extends FormRequest
{
    public function authorize(): bool { return true; }

    public function rules(): array
    {
        return [
            'name_ar'       => 'required|string|max:100',
            'name_en'       => 'required|string|max:100',
            'description_ar' => 'nullable|string',
            'description_en' => 'nullable|string',
            'min_score'     => 'required|integer|min:0|max:100',
            'max_score'     => 'required|integer|min:0|max:100|gte:min_score',
            'color'         => ['nullable', 'string', 'regex:/^#[0-9A-Fa-f]{6}$/'],
            'order'         => 'required|integer|min:0',
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $v) {
            $min = (int) $this->input('min_score');
            $max = (int) $this->input('max_score');

            $overlap = Level::where(function ($q) use ($min, $max) {
                $q->where('min_score', '<=', $max)->where('max_score', '>=', $min);
            })->exists();

            if ($overlap) {
                $v->errors()->add('min_score', 'Score range overlaps with an existing level.');
            }
        });
    }
}
