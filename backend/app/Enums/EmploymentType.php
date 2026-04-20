<?php

namespace App\Enums;

/**
 * Employment type for an employee record.
 *
 * Backed by string so it serialises directly into JSON / DB columns.
 */
enum EmploymentType: string
{
    case FullTime = 'full_time';
    case PartTime = 'part_time';
    case Contract = 'contract';

    /** Localised label for the admin UI dropdowns. */
    public function label(): string
    {
        return match ($this) {
            self::FullTime => 'Full Time',
            self::PartTime => 'Part Time',
            self::Contract => 'Contract',
        };
    }

    /** All values as a flat array — handy for `Rule::in()` in FormRequests. */
    public static function values(): array
    {
        return array_map(fn (self $c) => $c->value, self::cases());
    }
}
