<?php

namespace App\Enums;

/**
 * Workflow states for a weekly timesheet.
 *
 *  draft       → engineer is still entering hours
 *  submitted   → the range through `submitted_through` is awaiting a decision
 *  approved    → the most recent submission was approved
 *  rejected    → manager sent that range back; engineer can edit + resubmit
 *
 * These describe the CURRENT SUBMISSION, not the week. Since a submission
 * covers only `[open_from, submitted_through]`, an approved sheet can still
 * have editable days after the watermark, and a rejected one can still hold
 * an approved prefix. Editability is a question for the watermarks
 * (Timesheet::hasOpenDays / isDateEditable), never for this enum.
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
