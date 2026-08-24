<?php

namespace App\Http\Requests\Task;

use App\Enums\TaskRaciRole;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Validates the query-string filters for the task listing endpoints.
 *
 * Role scoping itself is enforced in TaskService::list (via
 * Task::scopeForUser) and the TaskPolicy — this request only sanitises
 * the shape of the incoming filters so the service never sees garbage.
 */
class ListTasksRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'project_id'           => ['sometimes', 'uuid', 'exists:projects,id'],
            'client_id'            => ['sometimes', 'uuid', 'exists:clients,id'],
            // Multi-select variants — the task list filter bar sends these.
            // The single-value keys above are kept for the project-scoped
            // list and any older callers; the service merges both.
            'project_ids'          => ['sometimes', 'array'],
            'project_ids.*'        => ['uuid', 'exists:projects,id'],
            'client_ids'           => ['sometimes', 'array'],
            'client_ids.*'         => ['uuid', 'exists:clients,id'],
            'status_id'            => ['sometimes', 'uuid', 'exists:task_statuses,id'],
            'assignee_employee_id'   => ['sometimes', 'uuid', 'exists:employees,id'],
            'assignee_employee_ids'   => ['sometimes', 'array'],
            'assignee_employee_ids.*' => ['uuid', 'exists:employees,id'],
            'reporter_user_id'     => ['sometimes', 'uuid', 'exists:users,id'],
            'raci_role'            => ['sometimes', Rule::enum(TaskRaciRole::class)],
            'search'               => ['sometimes', 'string', 'max:255'],
            'due_from'             => ['sometimes', 'date'],
            'due_to'               => ['sometimes', 'date', 'after_or_equal:due_from'],
            // Overdue filter: `only` = due on/before today & non-terminal;
            // `exclude` = future-dated, undated, or terminal.
            'overdue'              => ['sometimes', Rule::in(['only', 'exclude'])],
            // Omitted `sort` defaults to due_date asc in TaskService::list.
            'sort'                 => ['sometimes', Rule::in(['title', 'created_at', 'due_date', 'order'])],
            'direction'            => ['sometimes', Rule::in(['asc', 'desc'])],
            'page'                 => ['sometimes', 'integer', 'min:1'],
            'per_page'             => ['sometimes', 'integer', 'min:1', 'max:100'],
        ];
    }
}
