<?php

namespace App\Http\Requests\Task;

use App\Models\Task;
use App\Services\TaskStatusRequirementValidator;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class ChangeTaskStatusRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('changeStatus', $this->route('task')) ?? false;
    }

    public function rules(): array
    {
        return [
            'task_status_id' => ['required', 'uuid', 'exists:task_statuses,id'],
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
                if (! $task) {
                    return;
                }

                $requirements = app(TaskStatusRequirementValidator::class);
                $status = $requirements->statusFor($this->input('task_status_id'));

                $requirements->validate(
                    $validator,
                    $status,
                    $requirements->assignmentSnapshot($task),
                    $task->due_date,
                );
            },
        ];
    }
}
