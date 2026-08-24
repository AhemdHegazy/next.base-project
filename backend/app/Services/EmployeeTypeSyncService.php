<?php

namespace App\Services;

use App\Enums\PayScheme;
use App\Models\EmployeeType;

/**
 * Resolves employee_type_id to employment_type code and validates
 * compensation fields against the type's pay scheme.
 */
class EmployeeTypeSyncService
{
    public function resolveType(string $employeeTypeId): EmployeeType
    {
        $type = EmployeeType::query()->find($employeeTypeId);

        if (! $type || ! $type->is_active) {
            throw new \DomainException('Invalid or inactive employment type.');
        }

        return $type;
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public function normalizePayload(array $data): array
    {
        if (empty($data['employee_type_id'])) {
            return $data;
        }

        $type = $this->resolveType($data['employee_type_id']);
        $data['employment_type'] = $type->code;

        return $data;
    }

    public function paySchemeForType(EmployeeType $type): PayScheme
    {
        return $type->pay_scheme instanceof PayScheme
            ? $type->pay_scheme
            : PayScheme::from($type->pay_scheme);
    }
}
