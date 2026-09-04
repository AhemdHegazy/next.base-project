<?php

namespace App\Http\Requests\Project;

use App\Models\Project;
use App\Models\ProjectKind;
use App\Models\Employee;
use App\Models\User;
use App\Services\ProjectCodeGenerator;
use Closure;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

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
        return [
            'code' => [
                'sometimes',
                'nullable',
                'string',
                'max:64',
            ],
            'year' => ['sometimes', 'nullable', 'string', 'regex:/^(\d{2}|\d{4})$/'],

            // `required` (not `nullable`) so a project that predates
            // versioning can't be saved back with a blank version — once
            // an admin opens the edit form they must pick one.
            'version' => ['sometimes', 'required', 'integer', 'min:1', 'max:99'],

            'name' => ['sometimes', 'required', 'string', 'max:255'],

            'client_id' => ['sometimes', 'nullable', 'uuid', 'exists:clients,id'],
            'service_id' => ['sometimes', 'nullable', 'uuid', 'exists:services,id'],
            'service_ids' => ['sometimes', 'array'],
            'service_ids.*' => ['required', 'uuid', 'distinct', 'exists:services,id'],
            'project_kind_id' => ['sometimes', 'required', 'uuid', 'exists:project_kinds,id'],

            'country_id' => ['sometimes', 'nullable', 'uuid', 'exists:countries,id'],

            'project_manager_id' => [
                'sometimes',
                'nullable',
                'uuid',
                'exists:employees,id',
                $this->adminOnlyFieldRule('project_manager_id'),
                $this->managerEmployeeRule(),
            ],
            'manager_ids' => [
                'sometimes',
                'array',
                'min:1',
                $this->adminOnlyFieldRule('manager_ids'),
            ],
            'manager_ids.*' => ['required', 'uuid', 'distinct', 'exists:employees,id', $this->managerEmployeeRule()],

            // Reassigning accountants is admin-only — the assigned
            // PM (only non-admin who can update a project) must not be
            // able to silently swap the finance owners. Empty array
            // clears the assignment (same as today's nullable FK).
            'accountant_id' => [
                'sometimes',
                'nullable',
                'uuid',
                'exists:users,id',
                $this->adminOnlyFieldRule('accountant_id'),
                $this->accountantUserRule(),
            ],
            'accountant_ids' => [
                'sometimes',
                'array',
                $this->adminOnlyFieldRule('accountant_ids'),
            ],
            'accountant_ids.*' => ['required', 'uuid', 'distinct', 'exists:users,id', $this->accountantUserRule()],

            'file_uploader_manager_ids' => [
                'sometimes',
                'array',
                $this->adminOnlyFieldRule('file_uploader_manager_ids'),
            ],
            'file_uploader_manager_ids.*' => ['required', 'uuid', 'distinct', 'exists:employees,id', $this->managerEmployeeRule()],
            'file_uploader_accountant_ids' => [
                'sometimes',
                'array',
                $this->adminOnlyFieldRule('file_uploader_accountant_ids'),
            ],
            'file_uploader_accountant_ids.*' => ['required', 'uuid', 'distinct', 'exists:users,id', $this->accountantUserRule()],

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

    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($validator->errors()->isNotEmpty()) {
                    return;
                }

                /** @var Project|null $project */
                $project = $this->route('project');
                if (! $project) {
                    return;
                }

                $data = $validator->validated();
                if (array_key_exists('manager_ids', $data) && empty($data['manager_ids'])) {
                    $validator->errors()->add('manager_ids', 'At least one project manager is required.');
                    return;
                }
                if (
                    array_key_exists('project_manager_id', $data)
                    && empty($data['project_manager_id'])
                    && ! array_key_exists('manager_ids', $data)
                    && $project->managers()->count() <= 1
                ) {
                    $validator->errors()->add('project_manager_id', 'At least one project manager is required.');
                    return;
                }
                $next = array_merge($project->only([
                    'year',
                    'version',
                    'name',
                    'client_id',
                    'project_kind_id',
                ]), $data);

                $this->validateGeneratedProjectCode($validator, $project, $next);
                $this->validateClientSectorVersion($validator, $project, $next);
                $this->validateFileUploaderSubsets($validator, $project, $data);
            },
        ];
    }

    /**
     * Build a closure rule that rejects the field when a non-admin actor
     * tries to actually CHANGE it. We use a closure (rather than
     * `prohibited_unless`) because the admin check sits on the User model,
     * not the request body.
     *
     * This is a change check, not a presence check: the real edit form
     * (`formValuesToUpdatePayload` on the frontend) always sends every
     * admin-only field, populated from the loaded project, regardless of
     * the actor's role — the admin-only gating lives in the form's
     * *render*, not its state. A non-admin PM saving the form they can see
     * (e.g. renaming their own project) would otherwise 422 on the mere
     * presence of `manager_ids` / `project_manager_id` / `accountant_id`
     * / `accountant_ids` even though the submitted value is byte-for-byte what's already
     * persisted. So: submitting the field is fine as long as it matches
     * the current row; only an actual modification is rejected. A literal
     * admin is exempt entirely, same as before.
     */
    private function adminOnlyFieldRule(string $field): Closure
    {
        return function (string $attribute, mixed $value, Closure $fail) use ($field): void {
            if ($this->user()?->isAdmin()) {
                return;
            }

            if ($this->adminOnlyFieldUnchanged($field, $value)) {
                return;
            }

            $fail("The {$field} field can only be set by an administrator.");
        };
    }

    /**
     * Whether `$value` (the submitted value for `$field`) matches what is
     * currently persisted on the route-bound project. `manager_ids` /
     * `accountant_ids` are compared as a set (order-insensitive) against
     * the project's current pivot membership; everything else is a scalar
     * compare with type-aware normalisation so JSON string/number/null
     * quirks don't produce a false "changed" positive.
     */
    private function adminOnlyFieldUnchanged(string $field, mixed $value): bool
    {
        /** @var Project|null $project */
        $project = $this->route('project');
        if (! $project) {
            return false;
        }

        if ($field === 'manager_ids') {
            $current = $project->managers()
                ->pluck('employees.id')
                ->map(fn ($id) => (string) $id)
                ->sort()
                ->values()
                ->all();

            $submitted = collect(is_array($value) ? $value : [])
                ->map(fn ($id) => (string) $id)
                ->sort()
                ->values()
                ->all();

            return $current === $submitted;
        }

        if ($field === 'accountant_ids') {
            $current = $project->accountants()
                ->allRelatedIds()
                ->map(fn ($id) => (string) $id)
                ->sort()
                ->values()
                ->all();

            $submitted = collect(is_array($value) ? $value : [])
                ->map(fn ($id) => (string) $id)
                ->sort()
                ->values()
                ->all();

            return $current === $submitted;
        }

        if ($field === 'file_uploader_manager_ids') {
            return $this->uploaderIdsUnchanged(
                $project->managers()->where('project_manager.can_add_files', true)->pluck('employees.id')->all(),
                $value,
            );
        }

        if ($field === 'file_uploader_accountant_ids') {
            return $this->uploaderIdsUnchanged(
                $project->accountants()->where('project_accountant.can_add_files', true)->pluck('users.id')->all(),
                $value,
            );
        }

        $current = $project->getAttribute($field);

        if (in_array($field, ['estimated_hours_admin', 'contract_price_piasters', 'margin_price_piasters'], true)) {
            return $this->normalizeNullableFloat($current) === $this->normalizeNullableFloat($value);
        }

        // Scalar id fields (project_manager_id, accountant_id).
        return $this->normalizeNullableString($current) === $this->normalizeNullableString($value);
    }

    private function normalizeNullableFloat(mixed $value): ?float
    {
        return ($value === null || $value === '') ? null : round((float) $value, 2);
    }

    private function normalizeNullableString(mixed $value): ?string
    {
        return ($value === null || $value === '') ? null : (string) $value;
    }

    private function managerEmployeeRule(): Closure
    {
        return function (string $attribute, mixed $value, Closure $fail): void {
            if ($value === null || $value === '') {
                return;
            }

            $employee = Employee::query()->with('user')->find($value);
            if (! $employee || ! $employee->user || $employee->user->role !== 'manager') {
                $fail('One or more selected users are not managers.');
                return;
            }

            if ($employee->status?->value !== 'active' || $employee->user->suspended_at !== null) {
                $fail('Inactive managers cannot be assigned to a project.');
            }
        };
    }

    private function accountantUserRule(): Closure
    {
        return function (string $attribute, mixed $value, Closure $fail): void {
            if ($value === null || $value === '') {
                return;
            }
            $target = User::find($value);
            if (! $target || $target->role !== 'accountant') {
                $fail('The selected user must have the accountant role.');
            }
        };
    }

    /**
     * Year is part of the key: the same client may re-run a sector and
     * version in a different year, so only an exact (client, sector,
     * version, year) repeat is refused.
     *
     * Null-client and null-year projects are each treated as one explicit
     * bucket so SQL NULL semantics cannot accidentally allow duplicate
     * draft projects.
     *
     * @param array<string, mixed> $data
     */
    private function validateClientSectorVersion(Validator $validator, Project $project, array $data): void
    {
        if (($data['version'] ?? null) === null) {
            return;
        }

        // Soft-deleted projects do not reserve client/sector/version/year.
        $query = Project::query()
            ->whereKeyNot($project->id)
            ->where('project_kind_id', $data['project_kind_id'])
            ->where('version', $data['version']);

        $clientId = $data['client_id'] ?? null;
        $clientId === null
            ? $query->whereNull('client_id')
            : $query->where('client_id', $clientId);

        $year = $data['year'] ?? null;
        $year === null
            ? $query->whereNull('year')
            : $query->where('year', $year);

        if ($query->exists()) {
            $validator->errors()->add(
                'version',
                'A project with this sector, version and year already exists for the selected client.',
            );
        }
    }

    /** @param array<string, mixed> $data */
    private function validateGeneratedProjectCode(Validator $validator, Project $project, array $data): void
    {
        $kind = ProjectKind::query()->find($data['project_kind_id']);
        if (! $kind) {
            return;
        }

        $code = app(ProjectCodeGenerator::class)->build(
            $data['year'] ?? null,
            $kind->code,
            $data['version'] ?? null,
            $data['name'] ?? null,
        );

        if (Project::query()->whereKeyNot($project->id)->where('code', $code)->exists()) {
            $validator->errors()->add('code', 'This project code is already in use.');
        }
    }

    /**
     * @param  array<int, mixed>  $current
     */
    private function uploaderIdsUnchanged(array $current, mixed $value): bool
    {
        $currentNormalized = collect($current)
            ->map(fn ($id) => (string) $id)
            ->sort()
            ->values()
            ->all();

        $submitted = collect(is_array($value) ? $value : [])
            ->map(fn ($id) => (string) $id)
            ->sort()
            ->values()
            ->all();

        return $currentNormalized === $submitted;
    }

    /**
     * @param  array<string, mixed>  $data
     */
    private function validateFileUploaderSubsets(Validator $validator, Project $project, array $data): void
    {
        $managerIds = array_key_exists('manager_ids', $data)
            ? array_map('strval', $data['manager_ids'] ?? [])
            : $project->managers()->pluck('employees.id')->map(fn ($id) => (string) $id)->all();

        foreach ($data['file_uploader_manager_ids'] ?? [] as $index => $id) {
            if (! in_array((string) $id, $managerIds, true)) {
                $validator->errors()->add(
                    "file_uploader_manager_ids.{$index}",
                    'Each file uploader manager must be one of the selected project managers.',
                );
            }
        }

        $accountantIds = array_key_exists('accountant_ids', $data)
            ? array_map('strval', $data['accountant_ids'] ?? [])
            : $project->accountants()->pluck('users.id')->map(fn ($id) => (string) $id)->all();

        foreach ($data['file_uploader_accountant_ids'] ?? [] as $index => $id) {
            if (! in_array((string) $id, $accountantIds, true)) {
                $validator->errors()->add(
                    "file_uploader_accountant_ids.{$index}",
                    'Each file uploader accountant must be one of the selected accountants.',
                );
            }
        }
    }
}
