<?php

namespace App\Http\Requests\Task;

use App\Enums\TaskRaciRole;
use App\Models\Project;
use App\Models\Task;
use App\Services\TaskStatusRequirementValidator;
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
            'assignments'                    => ['sometimes', 'present', 'array'],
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

                /** @var Task|null $task */
                $task = $this->route('task');
                $projectId = $this->input('project_id', $task?->project_id);
                $project = $projectId ? Project::query()->find($projectId) : null;
                $clientId = $this->input(
                    'client_id',
                    $project?->client_id ?? $task?->project?->client_id,
                );

                if ($project && $clientId && $project->client_id !== $clientId) {
                    $validator->errors()->add('project_id', 'The selected project does not belong to the selected client.');
                }

                $requirements = app(TaskStatusRequirementValidator::class);
                $assignments = $this->has('assignments')
                    ? $this->input('assignments', [])
                    : ($task ? $requirements->assignmentSnapshot($task) : []);

                if ($this->has('assignments')) {
                    $requirements->validateUniquePairs($validator, $assignments);
                }

                $statusId = $this->has('task_status_id')
                    ? $this->input('task_status_id')
                    : $task?->task_status_id;
                $dueDate = $this->has('due_date')
                    ? $this->input('due_date')
                    : $task?->due_date;

                $requirements->validate(
                    $validator,
                    $requirements->statusFor($statusId),
                    $assignments,
                    $dueDate,
                );
            },
        ];
    }
}
