<?php

namespace App\Enums;

enum TaskRaciRole: string
{
    case Responsible = 'responsible';
    case Accountable = 'accountable';
    case Consulted   = 'consulted';
    case Informed    = 'informed';

    public function label(): string
    {
        return match($this) {
            self::Responsible => 'Responsible',
            self::Accountable => 'Accountable',
            self::Consulted   => 'Consulted',
            self::Informed    => 'Informed',
        };
    }
}
