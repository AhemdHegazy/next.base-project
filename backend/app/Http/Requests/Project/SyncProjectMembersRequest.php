<?php

namespace App\Http\Requests\Project;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Validates the request body for `PUT /api/v1/projects/{project}/members`.
 *
 * Full-replace sync: the `employee_ids` array is the *complete* picked
 * roster, not a delta. `present` (not `required`) so an empty array is
 * a legal "remove everyone" payload.
 */
class SyncProjectMembersRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('update', $this->route('project')) ?? false;
    }

    public function rules(): array
    {
        return [
            'employee_ids' => ['present', 'array'],
            'employee_ids.*' => ['uuid', 'exists:employees,id'],
        ];
    }
}
