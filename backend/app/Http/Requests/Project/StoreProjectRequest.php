<?php

namespace App\Http\Requests\Project;

use App\Enums\ProjectStatus;
use App\Models\Project;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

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

            // Free-form description shown on the project detail page.
            'description' => ['nullable', 'string', 'max:10000'],

            'address' => ['nullable', 'string', 'max:500'],
            'contact_person_name' => ['nullable', 'string', 'max:255'],
            'contact_person_email' => ['nullable', 'string', 'email', 'max:255'],
            'contact_person_phone' => ['nullable', 'string', 'max:32'],

            // Defaults to `active` on the backend if omitted.
            'status' => ['nullable', Rule::enum(ProjectStatus::class)],
        ];
    }
}
