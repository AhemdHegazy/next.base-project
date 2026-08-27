<?php

namespace App\Http\Requests\TaskStatus;

use App\Models\TaskStatus;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class StoreTaskStatusRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', TaskStatus::class) ?? false;
    }

    public function rules(): array
    {
        return [
            'name'                   => ['required', 'string', 'max:100'],
            'color'                  => ['required', 'string', 'regex:/^#[0-9a-fA-F]{6}$/'],
            'order'                  => ['nullable', 'integer', 'min:0'],
            'is_default'             => ['nullable', 'boolean'],
            'is_terminal'            => ['nullable', 'boolean'],
            'shows_overdue_badge'    => ['nullable', 'boolean'],
            'requires_responsible'   => ['nullable', 'boolean'],
            'requires_accountable'   => ['nullable', 'boolean'],
            'requires_consulted'     => ['nullable', 'boolean'],
            'requires_informed'      => ['nullable', 'boolean'],
            'requires_due_date'      => ['nullable', 'boolean'],
        ];
    }

    public function after(): array
    {
        return [
            function (Validator $validator): void {
                // The default status is where a task lands after every RACI
                // hand-off. If it were also terminal, arriving there would
                // instantly "complete" the next stage and the chain would run
                // itself to the end in one hop. TaskRaciChainService guards
                // against it at read time; refuse to create it in the first place.
                if ($this->boolean('is_default') && $this->boolean('is_terminal')) {
                    $validator->errors()->add(
                        'is_terminal',
                        'A status cannot be both the default and a terminal status.',
                    );
                }
            },
        ];
    }
}
