<?php

namespace App\Http\Requests\Task;

use App\Enums\TaskRaciRole;
use App\Models\Project;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class UpdateTaskRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('update', $this->route('task')) ?? false;
    }

    public function rules(): array
    {
        return [
            'client_id'                      => ['sometimes', 'required', 'uuid', 'exists:clients,id'],
            'project_id'                     => ['sometimes', 'required', 'uuid', 'exists:projects,id'],
            'title'                          => ['sometimes', 'required', 'string', 'max:500'],
            'description'                    => ['sometimes', 'nullable', 'string', 'max:20000'],
            'task_status_id'                 => ['sometimes', 'nullable', 'uuid', 'exists:task_statuses,id'],
            'due_date'                       => ['sometimes', 'nullable', 'date'],
            'assignments'                    => ['sometimes', 'array', 'min:1'],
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

                $task = $this->route('task');
                $projectId = $this->input('project_id', $task?->project_id);
                $clientId = $this->input('client_id', $task?->project?->client_id);

                $project = $projectId ? Project::query()->find($projectId) : null;
                if ($project && $clientId && $project->client_id !== $clientId) {
                    $validator->errors()->add('project_id', 'The selected project does not belong to the selected client.');
                }

                if ($this->has('assignments')) {
                    $this->validateRaciAssignments($validator, $this->input('assignments', []));
                    return;
                }

                if ($task && ! $task->assignments()->where('raci_role', TaskRaciRole::Responsible->value)->exists()) {
                    $validator->errors()->add('assignments', 'At least one Responsible employee is required.');
                }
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
