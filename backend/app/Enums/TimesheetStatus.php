<?php

namespace App\Enums;

/**
 * Workflow states for a weekly timesheet.
 *
 *  draft       → engineer is still entering hours
 *  submitted   → engineer is done, awaiting manager/admin approval
 *  approved    → locked, eligible for payroll calculation
 *  rejected    → manager sent it back; engineer can edit + resubmit
 */
enum TimesheetStatus: string
{
    case Draft = 'draft';
    case Submitted = 'submitted';
    case Approved = 'approved';
    case Rejected = 'rejected';

    public function label(): string
    {
        return match ($this) {
            self::Draft => 'Draft',
            self::Submitted => 'Submitted',
            self::Approved => 'Approved',
            self::Rejected => 'Rejected',
        };
    }

    /** Editable means the engineer can still add/change entries. */
    public function isEditable(): bool
    {
        return $this === self::Draft || $this === self::Rejected;
    }

    /** Awaiting a manager/admin decision. */
    public function isPendingApproval(): bool
    {
        return $this === self::Submitted;
    }

    public static function values(): array
    {
        return array_map(fn (self $c) => $c->value, self::cases());
    }
}
