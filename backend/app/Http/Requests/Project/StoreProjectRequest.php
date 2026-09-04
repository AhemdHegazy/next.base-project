<?php

namespace App\Http\Requests\Project;

use App\Models\Project;
use App\Models\ProjectKind;
use App\Models\Employee;
use App\Services\ProjectCodeGenerator;
use App\Models\User;
use Closure;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

/**
 * Validates the request body for `POST /api/v1/projects`.
 *
 * Client / service / project kind are now UUID FKs to their
 * respective reference tables. The client and service fields are
 * nullable (a draft project can exist before the client is
 * finalised) but the project kind is required.
 */
class StoreProjectRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', Project::class) ?? false;
    }

    public function rules(): array
    {
        return [
            // The backend generates the final code independently. This
            // optional field is accepted for frontend preview parity only;
            // uniqueness is checked against the generated value below.
            'code' => ['nullable', 'string', 'max:64'],

            // Two- or four-digit year — both are valid inputs to the code
            // generator ("26" → 26-TOP01-…, "2026" → 2026-TLB02-…).
            'year' => ['required', 'string', 'regex:/^(\d{2}|\d{4})$/'],

            // Project version, part of the generated code's middle segment
            // (sector code + zero-padded version, e.g. TLB02). Required on
            // create; existing pre-versioning rows stay null until edited.
            'version' => ['required', 'integer', 'min:1', 'max:99'],

            'name' => ['required', 'string', 'max:255'],

            'client_id' => ['nullable', 'uuid', 'exists:clients,id'],
            'service_id' => ['nullable', 'uuid', 'exists:services,id'],
            'service_ids' => ['nullable', 'array'],
            'service_ids.*' => ['required', 'uuid', 'distinct', 'exists:services,id'],
            'project_kind_id' => ['required', 'uuid', 'exists:project_kinds,id'],

            'country_id' => ['nullable', 'uuid', 'exists:countries,id'],

            'project_manager_id' => ['nullable', 'uuid', 'exists:employees,id', $this->managerEmployeeRule()],
            // Exact-role check on purpose: managers are admin-equivalent for
            // authorization, but they still create projects without naming a
            // manager up front (ProjectService assigns them). Only a literal
            // admin has to pick one.
            'manager_ids' => [$this->user()?->hasExactRole('admin') ? 'required' : 'nullable', 'array', $this->user()?->hasExactRole('admin') ? 'min:1' : 'nullable'],
            'manager_ids.*' => ['required', 'uuid', 'distinct', 'exists:employees,id', $this->managerEmployeeRule()],

            // Accountants per project. Defaults to the oldest accountant
            // user when both `accountant_ids` and `accountant_id` are
            // omitted (handled by ProjectService). The closure asserts
            // each chosen user actually has the accountant role.
            'accountant_id' => [
                'nullable',
                'uuid',
                'exists:users,id',
                $this->accountantUserRule(),
            ],
            'accountant_ids' => ['nullable', 'array'],
            'accountant_ids.*' => ['required', 'uuid', 'distinct', 'exists:users,id', $this->accountantUserRule()],

            // Subset of manager_ids / accountant_ids who may upload files.
            // Omitted → everyone assigned can upload. Empty → only admin.
            'file_uploader_manager_ids' => ['nullable', 'array'],
            'file_uploader_manager_ids.*' => ['required', 'uuid', 'distinct', 'exists:employees,id', $this->managerEmployeeRule()],
            'file_uploader_accountant_ids' => ['nullable', 'array'],
            'file_uploader_accountant_ids.*' => ['required', 'uuid', 'distinct', 'exists:users,id', $this->accountantUserRule()],

            // Free-form description shown on the project detail page.
            'description' => ['nullable', 'string', 'max:10000'],

            'address' => ['nullable', 'string', 'max:500'],
            'contact_person_name' => ['nullable', 'string', 'max:255'],
            'contact_person_email' => ['nullable', 'string', 'email', 'max:255'],
            'contact_person_phone' => ['nullable', 'string', 'max:32'],

            // Profitability planning fields. All nullable; only admins
            // can set the price thresholds (manager edit-permission is
            // enforced server-side in UpdateProjectRequest, but creation
            // is admin-only via ProjectPolicy::create()).
            'estimated_hours_admin' => ['nullable', 'numeric', 'min:0', 'max:999999.99'],
            'estimated_hours_manager' => ['nullable', 'numeric', 'min:0', 'max:999999.99'],
            'contract_price_piasters' => ['nullable', 'integer', 'min:0'],
            'margin_price_piasters' => [
                'nullable',
                'integer',
                'min:0',
                function (string $attribute, mixed $value, Closure $fail): void {
                    $contract = $this->input('contract_price_piasters');
                    if ($value !== null && $contract !== null && (int) $value > (int) $contract) {
                        $fail('The margin price must be less than or equal to the contract price.');
                    }
                },
            ],

            // Admin-managed lifecycle status. Defaults to the configured
            // default status (handled by ProjectService) when omitted.
            'project_status_id' => ['nullable', 'uuid', 'exists:project_statuses,id'],
        ];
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

    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($validator->errors()->isNotEmpty()) {
                    return;
                }

                $data = $validator->validated();
                if ($this->user()?->hasExactRole('admin') && empty($data['manager_ids'] ?? [])) {
                    $validator->errors()->add('manager_ids', 'At least one project manager is required.');
                    return;
                }
                $this->validateGeneratedProjectCode($validator, $data);
                $this->validateClientSectorVersion($validator, $data);
                $this->validateFileUploaderSubsets($validator, $data);
            },
        ];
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
    private function validateClientSectorVersion(Validator $validator, array $data): void
    {
        // Soft-deleted projects do not reserve client/sector/version/year.
        $query = Project::query()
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
    private function validateGeneratedProjectCode(Validator $validator, array $data): void
    {
        $kind = ProjectKind::query()->find($data['project_kind_id']);
        if (! $kind) {
            return;
        }

        $code = app(ProjectCodeGenerator::class)->build(
            $data['year'] ?? null,
            $kind->code,
            $data['version'],
            $data['name'],
        );

        if (Project::query()->where('code', $code)->exists()) {
            $validator->errors()->add('code', 'This project code is already in use.');
        }
    }

    /**
     * Uploader lists must be a subset of the people assigned on this request.
     *
     * @param  array<string, mixed>  $data
     */
    private function validateFileUploaderSubsets(Validator $validator, array $data): void
    {
        $managerIds = array_map('strval', $data['manager_ids'] ?? []);
        foreach ($data['file_uploader_manager_ids'] ?? [] as $index => $id) {
            if (! in_array((string) $id, $managerIds, true)) {
                $validator->errors()->add(
                    "file_uploader_manager_ids.{$index}",
                    'Each file uploader manager must be one of the selected project managers.',
                );
            }
        }

        $accountantIds = array_map('strval', $data['accountant_ids'] ?? []);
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
