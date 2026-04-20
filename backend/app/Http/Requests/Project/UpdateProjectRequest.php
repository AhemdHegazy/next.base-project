<?php

namespace App\Http\Requests\Project;

use App\Enums\ProjectStatus;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Validates the request body for `PUT /api/v1/projects/{project}`.
 *
 * Every field is `sometimes` — partial updates are allowed. The
 * `code` unique check ignores the current row so admins can save the
 * form without the server rejecting "this code already exists" on
 * their own project.
 */
class UpdateProjectRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('update', $this->route('project')) ?? false;
    }

    public function rules(): array
    {
        $projectId = $this->route('project')?->id;

        return [
            'code' => [
                'sometimes',
                'required',
                'string',
                'max:32',
                Rule::unique('projects', 'code')->ignore($projectId),
            ],

            'name' => ['sometimes', 'required', 'string', 'max:255'],

            'client_id' => ['sometimes', 'nullable', 'uuid', 'exists:clients,id'],
            'service_id' => ['sometimes', 'nullable', 'uuid', 'exists:services,id'],
            'project_kind_id' => ['sometimes', 'required', 'uuid', 'exists:project_kinds,id'],

            'country_id' => ['sometimes', 'nullable', 'uuid', 'exists:countries,id'],

            'description' => ['sometimes', 'nullable', 'string', 'max:10000'],

            'address' => ['sometimes', 'nullable', 'string', 'max:500'],
            'contact_person_name' => ['sometimes', 'nullable', 'string', 'max:255'],
            'contact_person_email' => ['sometimes', 'nullable', 'string', 'email', 'max:255'],
            'contact_person_phone' => ['sometimes', 'nullable', 'string', 'max:32'],

            'status' => ['sometimes', 'required', Rule::enum(ProjectStatus::class)],
        ];
    }
}
