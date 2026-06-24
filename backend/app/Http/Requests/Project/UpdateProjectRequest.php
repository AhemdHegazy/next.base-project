<?php

namespace App\Http\Requests\Project;

use App\Models\User;
use Closure;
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

            'project_manager_id' => ['sometimes', 'nullable', 'uuid', 'exists:employees,id'],

            // Reassigning the accountant is admin-only — the assigned
            // PM (only non-admin who can update a project) must not be
            // able to silently swap the finance owner.
            'accountant_id' => [
                'sometimes',
                'nullable',
                'uuid',
                'exists:users,id',
                $this->adminOnlyFieldRule('accountant_id'),
                function (string $attribute, mixed $value, Closure $fail): void {
                    if ($value === null) {
                        return;
                    }
                    $target = User::find($value);
                    if (! $target || $target->role !== 'accountant') {
                        $fail('The selected user must have the accountant role.');
                    }
                },
            ],

            'description' => ['sometimes', 'nullable', 'string', 'max:10000'],

            'address' => ['sometimes', 'nullable', 'string', 'max:500'],
            'contact_person_name' => ['sometimes', 'nullable', 'string', 'max:255'],
            'contact_person_email' => ['sometimes', 'nullable', 'string', 'email', 'max:255'],
            'contact_person_phone' => ['sometimes', 'nullable', 'string', 'max:32'],

            // Profitability fields — admin can edit all four. The
            // assigned PM (the only non-admin who can update a project
            // at all) may only edit `estimated_hours_manager`; everything
            // else is rejected at field level.
            'estimated_hours_admin' => [
                'sometimes',
                'nullable',
                'numeric',
                'min:0',
                'max:999999.99',
                $this->adminOnlyFieldRule('estimated_hours_admin'),
            ],
            'estimated_hours_manager' => ['sometimes', 'nullable', 'numeric', 'min:0', 'max:999999.99'],
            'contract_price_piasters' => [
                'sometimes',
                'nullable',
                'integer',
                'min:0',
                $this->adminOnlyFieldRule('contract_price_piasters'),
            ],
            'margin_price_piasters' => [
                'sometimes',
                'nullable',
                'integer',
                'min:0',
                $this->adminOnlyFieldRule('margin_price_piasters'),
                function (string $attribute, mixed $value, Closure $fail): void {
                    if ($value === null) {
                        return;
                    }
                    // Compare against the contract price the request is
                    // setting if present, otherwise fall back to the
                    // current row's value so a partial PATCH that only
                    // updates margin still gets validated against the
                    // existing contract.
                    $contract = $this->has('contract_price_piasters')
                        ? $this->input('contract_price_piasters')
                        : $this->route('project')?->contract_price_piasters;
                    if ($contract !== null && (int) $value > (int) $contract) {
                        $fail('The margin price must be less than or equal to the contract price.');
                    }
                },
            ],

            'project_status_id' => ['sometimes', 'required', 'uuid', 'exists:project_statuses,id'],
        ];
    }

    /**
     * Build a closure rule that rejects the field when a non-admin actor
     * tries to set it. We use a closure (rather than `prohibited_unless`)
     * because the admin check sits on the User model, not the request body.
     */
    private function adminOnlyFieldRule(string $field): Closure
    {
        return function (string $attribute, mixed $value, Closure $fail) use ($field): void {
            if (! $this->user()?->isAdmin()) {
                $fail("The {$field} field can only be set by an administrator.");
            }
        };
    }
}
