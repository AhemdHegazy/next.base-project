<?php

namespace App\Enums;

enum SalarySlipStatus: string
{
    case Pending = 'pending';
    case Paid = 'paid';

    public function isPaid(): bool
    {
        return $this === self::Paid;
    }
}
