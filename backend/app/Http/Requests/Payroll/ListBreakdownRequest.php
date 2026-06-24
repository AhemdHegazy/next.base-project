<?php

namespace App\Http\Requests\Payroll;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Validates the query-string filters for the per-project and per-client
 * cost breakdown endpoints (and their Excel exports).
 *
 * The Projects tab uses project_id + client_id + sort; the Clients tab
 * uses client_id + sort. All keys are optional and composable. `sort`
 * accepts `hours` (regular + overtime) or `total_pay`.
 */
class ListBreakdownRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->hasRole('admin') ?? false;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'project_id' => ['sometimes', 'uuid', 'exists:projects,id'],
            'client_id' => ['sometimes', 'uuid', 'exists:clients,id'],
            'sort' => ['sometimes', Rule::in(['hours', 'total_pay'])],
            'direction' => ['sometimes', Rule::in(['asc', 'desc'])],
        ];
    }
}
