<?php

namespace App\Policies;

use App\Models\PayrollPeriod;
use App\Models\SalarySlip;
use App\Models\User;

class PayrollPolicy
{
    public function viewAny(User $user): bool
    {
        // Accountants get read access (FEAT-010); results are project-scoped in
        // the controller. The manager allowance predates this and is currently
        // unreachable (route middleware) — left intact deliberately.
        return $user->hasRole('admin') || $user->hasRole('manager') || $user->hasRole('accountant');
    }

    public function view(User $user, PayrollPeriod $period): bool
    {
        return $user->hasRole('admin') || $user->hasRole('manager') || $user->hasRole('accountant');
    }

    public function generate(User $user): bool
    {
        return $user->hasRole('admin');
    }

    public function markPaid(User $user, PayrollPeriod $period): bool
    {
        return $user->hasRole('admin') && ! $period->isPaid();
    }

    public function markSlipPaid(User $user, SalarySlip $slip): bool
    {
        return $user->hasRole('admin') && ! $slip->isPaid();
    }

    public function delete(User $user, PayrollPeriod $period): bool
    {
        return $user->hasRole('admin') && ! $period->isPaid();
    }
}
