<?php

namespace App\Http\Requests\Task;

use App\Enums\TaskRaciRole;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateTaskRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('update', $this->route('task')) ?? false;
    }

    public function rules(): array
    {
        return [
            'title'                          => ['sometimes', 'required', 'string', 'max:500'],
            'description'                    => ['sometimes', 'nullable', 'string', 'max:20000'],
            'task_status_id'                 => ['sometimes', 'nullable', 'uuid', 'exists:task_statuses,id'],
            'admin_due_date'                 => ['sometimes', 'nullable', 'date'],
            'engineer_due_date'              => ['sometimes', 'nullable', 'date'],
            'assignments'                    => ['sometimes', 'nullable', 'array'],
            'assignments.*.employee_id'      => ['required_with:assignments', 'uuid', 'exists:employees,id'],
            'assignments.*.raci_role'        => ['required_with:assignments', Rule::enum(TaskRaciRole::class)],
        ];
    }
}
