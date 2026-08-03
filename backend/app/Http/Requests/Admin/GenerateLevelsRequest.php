<?php

namespace App\Http\Requests\Admin;

use App\Domain\Levels\DefaultLevelBands;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class GenerateLevelsRequest extends FormRequest
{
    /** type => the table its owner_id must exist in. */
    private const OWNER_TABLES = [
        'assessment' => 'assessments',
        'category'   => 'categories',
    ];

    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            // Skills are absent by design — see DefaultLevelBands.
            'type'     => ['required', Rule::in(DefaultLevelBands::types())],
            'owner_id' => ['required', 'integer', 'min:1'],
        ];
    }

    /**
     * The owner table depends on the submitted type, so `exists` cannot be
     * expressed as a static rule.
     */
    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $v) {
            $table = self::OWNER_TABLES[$this->input('type')] ?? null;

            if ($table === null) {
                return; // an invalid type is already reported by rules()
            }

            if (! DB::table($table)->where('id', $this->input('owner_id'))->exists()) {
                $v->errors()->add('owner_id', 'The selected owner does not exist.');
            }
        });
    }
}
