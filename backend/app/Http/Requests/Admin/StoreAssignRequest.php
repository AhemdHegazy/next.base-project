<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class StoreAssignRequest extends FormRequest
{
    public function authorize(): bool { return true; }

    public function rules(): array
    {
        return [
            'assessment_id'  => 'required|exists:assessments,id',
            'assignable_type' => 'required|in:department,school',
            'assignable_id'  => 'required|integer',
            'starts_at'      => 'nullable|date',
            'ends_at'        => 'nullable|date|after:starts_at',
            'is_active'      => 'sometimes|boolean',
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $v) {
            $type  = $this->input('assignable_type');
            $id    = $this->input('assignable_id');
            $table = $type === 'department' ? 'departments' : 'schools';

            if ($id && !\DB::table($table)->where('id', $id)->exists()) {
                $v->errors()->add('assignable_id', "The selected {$type} does not exist.");
            }
        });
    }

    public function validated($key = null, $default = null): array
    {
        $data = parent::validated($key, $default);

        $type   = $data['assignable_type'];
        $data['assignable_type'] = match ($type) {
            'department' => \App\Models\Department::class,
            'school'     => \App\Models\School::class,
        };

        return $data;
    }
}
