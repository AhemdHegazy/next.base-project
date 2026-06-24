<?php

namespace App\Policies;

use App\Models\PayrollPeriod;
use App\Models\SalarySlip;
use App\Models\User;

class PayrollPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->hasRole('admin') || $user->hasRole('manager');
    }

    public function view(User $user, PayrollPeriod $period): bool
    {
        return $user->hasRole('admin') || $user->hasRole('manager');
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
