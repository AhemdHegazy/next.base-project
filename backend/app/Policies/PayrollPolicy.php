<?php

namespace App\Policies;

use App\Enums\AccessPermission;
use App\Models\PayrollPeriod;
use App\Models\SalarySlip;
use App\Models\User;
use App\Services\AccessService;

class PayrollPolicy
{
    public function __construct(
        private readonly AccessService $access,
    ) {
    }

    public function viewAny(User $user): bool
    {
        return $this->access->can($user, AccessPermission::PayrollView);
    }

    public function view(User $user, PayrollPeriod $period): bool
    {
        return $this->access->can($user, AccessPermission::PayrollView);
    }

    public function generate(User $user): bool
    {
        return $this->access->can($user, AccessPermission::PayrollCreate)
            || $this->access->can($user, AccessPermission::PayrollCreateSingle);
    }

    /**
     * Full-month generate (no employee_ids filter) requires payroll.create.
     * A filtered/single-employee run is allowed with create OR create_single.
     *
     * @param  list<string>|null  $employeeIds
     */
    public function generateForScope(User $user, ?array $employeeIds): bool
    {
        if ($this->access->can($user, AccessPermission::PayrollCreate)) {
            return true;
        }

        return $this->access->can($user, AccessPermission::PayrollCreateSingle)
            && is_array($employeeIds)
            && count($employeeIds) > 0;
    }

    public function viewEmployee(User $user): bool
    {
        return $this->access->can($user, AccessPermission::PayrollViewEmployee);
    }

    public function markPaid(User $user, PayrollPeriod $period): bool
    {
        return $user->isAdmin()
            && $this->access->can($user, AccessPermission::PayrollCreate)
            && ! $period->isPaid();
    }

    public function markSlipPaid(User $user, SalarySlip $slip): bool
    {
        return $user->isAdmin()
            && $this->access->can($user, AccessPermission::PayrollCreate)
            && ! $slip->isPaid();
    }

    public function delete(User $user, PayrollPeriod $period): bool
    {
        return $user->isAdmin()
            && $this->access->can($user, AccessPermission::PayrollCreate)
            && ! $period->isPaid();
    }
}
