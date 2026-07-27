<?php

namespace App\Http\Requests\Task;

use App\Enums\TaskRaciRole;
use App\Models\Project;
use App\Models\Task;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class StoreTaskRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', Task::class) ?? false;
    }

    public function rules(): array
    {
        return [
            'client_id'                      => ['required', 'uuid', 'exists:clients,id'],
            'project_id'                     => ['required', 'uuid', 'exists:projects,id'],
            'title'                          => ['required', 'string', 'max:500'],
            'description'                    => ['nullable', 'string', 'max:20000'],
            'task_status_id'                 => ['nullable', 'uuid', 'exists:task_statuses,id'],
            'due_date'                       => ['nullable', 'date'],
            'assignments'                    => ['required', 'array', 'min:1'],
            'assignments.*.employee_id'      => ['required_with:assignments', 'uuid', 'exists:employees,id'],
            'assignments.*.raci_role'        => ['required_with:assignments', Rule::enum(TaskRaciRole::class)],
        ];
    }

    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($validator->errors()->isNotEmpty()) {
                    return;
                }

                $project = Project::query()->find($this->input('project_id'));
                if ($project && $project->client_id !== $this->input('client_id')) {
                    $validator->errors()->add('project_id', 'The selected project does not belong to the selected client.');
                }

                $this->validateRaciAssignments($validator, $this->input('assignments', []));
            },
        ];
    }

    private function validateRaciAssignments(Validator $validator, array $assignments): void
    {
        $hasResponsible = false;
        $seen = [];

        foreach ($assignments as $assignment) {
            $role = $assignment['raci_role'] ?? null;
            $employeeId = $assignment['employee_id'] ?? null;
            if ($role === TaskRaciRole::Responsible->value) {
                $hasResponsible = true;
            }

            $key = "{$role}:{$employeeId}";
            if (isset($seen[$key])) {
                $validator->errors()->add('assignments', 'The same employee cannot be selected twice for the same RACI role.');
                return;
            }
            $seen[$key] = true;
        }

        if (! $hasResponsible) {
            $validator->errors()->add('assignments', 'At least one Responsible employee is required.');
        }
    }
}
