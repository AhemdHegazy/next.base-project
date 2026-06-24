<?php

namespace App\Enums;

enum PayrollPeriodStatus: string
{
    case Generated = 'generated';
    case Paid = 'paid';

    public function isPaid(): bool
    {
        return $this === self::Paid;
    }
}
