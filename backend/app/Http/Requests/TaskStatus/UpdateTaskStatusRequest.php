<?php

namespace App\Http\Requests\TaskStatus;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class UpdateTaskStatusRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('update', $this->route('taskStatus')) ?? false;
    }

    public function rules(): array
    {
        return [
            'name'                   => ['sometimes', 'required', 'string', 'max:100'],
            'color'                  => ['sometimes', 'required', 'string', 'regex:/^#[0-9a-fA-F]{6}$/'],
            'order'                  => ['sometimes', 'nullable', 'integer', 'min:0'],
            'is_default'             => ['sometimes', 'nullable', 'boolean'],
            'is_terminal'            => ['sometimes', 'nullable', 'boolean'],
            'shows_overdue_badge'    => ['sometimes', 'nullable', 'boolean'],
            'requires_responsible'   => ['sometimes', 'nullable', 'boolean'],
            'requires_accountable'   => ['sometimes', 'nullable', 'boolean'],
            'requires_consulted'     => ['sometimes', 'nullable', 'boolean'],
            'requires_informed'      => ['sometimes', 'nullable', 'boolean'],
            'requires_due_date'      => ['sometimes', 'nullable', 'boolean'],
        ];
    }

    public function after(): array
    {
        return [
            function (Validator $validator): void {
                // See StoreTaskStatusRequest — a status that is both the
                // default and terminal would make every RACI hand-off complete
                // the next stage on arrival. Merge against the stored row so a
                // partial PATCH that flips only one of the two is caught.
                $status = $this->route('taskStatus');

                $isDefault  = $this->has('is_default')
                    ? $this->boolean('is_default')
                    : (bool) $status?->is_default;

                $isTerminal = $this->has('is_terminal')
                    ? $this->boolean('is_terminal')
                    : (bool) $status?->is_terminal;

                if ($isDefault && $isTerminal) {
                    $validator->errors()->add(
                        'is_terminal',
                        'A status cannot be both the default and a terminal status.',
                    );
                }
            },
        ];
    }
}
