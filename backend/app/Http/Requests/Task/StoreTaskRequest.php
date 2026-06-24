<?php

namespace App\Http\Requests\Task;

use App\Enums\TaskRaciRole;
use App\Models\Task;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreTaskRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', Task::class) ?? false;
    }

    public function rules(): array
    {
        return [
            'project_id'                     => ['required', 'uuid', 'exists:projects,id'],
            'title'                          => ['required', 'string', 'max:500'],
            'description'                    => ['nullable', 'string', 'max:20000'],
            'task_status_id'                 => ['nullable', 'uuid', 'exists:task_statuses,id'],
            'admin_due_date'                 => ['nullable', 'date'],
            'engineer_due_date'              => ['nullable', 'date'],
            'assignments'                    => ['nullable', 'array'],
            'assignments.*.employee_id'      => ['required_with:assignments', 'uuid', 'exists:employees,id'],
            'assignments.*.raci_role'        => ['required_with:assignments', Rule::enum(TaskRaciRole::class)],
        ];
    }
}
