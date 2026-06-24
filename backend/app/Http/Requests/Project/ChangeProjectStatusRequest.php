<?php

namespace App\Http\Requests\Project;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Validates `PATCH /api/v1/projects/{project}/status`.
 *
 * Authorization mirrors a project update: admins always, the project's
 * manager for projects they lead (see {@see \App\Policies\ProjectPolicy}).
 */
class ChangeProjectStatusRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('update', $this->route('project')) ?? false;
    }

    public function rules(): array
    {
        return [
            'project_status_id' => ['required', 'uuid', 'exists:project_statuses,id'],
        ];
    }
}
