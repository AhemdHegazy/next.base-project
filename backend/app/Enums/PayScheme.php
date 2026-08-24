<?php

namespace App\Enums;

/**
 * How payroll computes compensation for employees of this type.
 *
 * full_time  — monthly basic salary with monthly-hour commitment + OT.
 * part_time  — hourly rate with half-month-hour commitment + OT.
 * freelance  — hourly rate only, no OT.
 */
enum PayScheme: string
{
    case FullTime = 'full_time';
    case PartTime = 'part_time';
    case Freelance = 'freelance';

    public function label(): string
    {
        return match ($this) {
            self::FullTime => 'Full time (monthly salary)',
            self::PartTime => 'Part time (hourly + half commitment)',
            self::Freelance => 'Freelance / contract (hourly only)',
        };
    }

    public static function values(): array
    {
        return array_map(fn (self $c) => $c->value, self::cases());
    }
}
