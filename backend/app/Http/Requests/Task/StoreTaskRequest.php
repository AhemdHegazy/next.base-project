<?php

namespace App\Http\Requests\Task;

use App\Enums\TaskRaciRole;
use App\Models\Project;
use App\Models\Task;
use App\Services\TaskStatusRequirementValidator;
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
            'assignments'                    => ['present', 'array'],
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

                $assignments = $this->input('assignments', []);
                $requirements = app(TaskStatusRequirementValidator::class);
                $requirements->validateUniquePairs($validator, $assignments);
                $requirements->validate(
                    $validator,
                    $requirements->statusFor($this->input('task_status_id')),
                    $assignments,
                    $this->input('due_date'),
                );
            },
        ];
    }
}
