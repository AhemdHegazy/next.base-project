<?php

namespace App\Http\Requests\Project;

use App\Models\Project;
use App\Models\User;
use Closure;
use Illuminate\Foundation\Http\FormRequest;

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
            // Project code follows the customer's existing "25-BLD03" /
            // "23-M01" convention. Unique, short, case-sensitive.
            'code' => ['required', 'string', 'max:32', 'unique:projects,code'],

            'name' => ['required', 'string', 'max:255'],

            'client_id' => ['nullable', 'uuid', 'exists:clients,id'],
            'service_id' => ['nullable', 'uuid', 'exists:services,id'],
            'project_kind_id' => ['required', 'uuid', 'exists:project_kinds,id'],

            'country_id' => ['nullable', 'uuid', 'exists:countries,id'],

            'project_manager_id' => ['nullable', 'uuid', 'exists:employees,id'],

            // Single accountant per project. Defaults to the oldest
            // accountant user when omitted (handled by ProjectService).
            // The closure asserts the chosen user actually has the
            // accountant role — a stale uuid pointing at a deleted or
            // role-changed user is rejected with 422 instead of being
            // silently saved.
            'accountant_id' => [
                'nullable',
                'uuid',
                'exists:users,id',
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
}
