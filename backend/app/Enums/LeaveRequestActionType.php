<?php

namespace App\Enums;

/**
 * Entry types on the immutable leave_request_actions audit trail.
 * (Named ...ActionType so it can't collide with the
 * App\Models\LeaveRequestAction Eloquent model.)
 */
enum LeaveRequestActionType: string
{
    case Submitted = 'submitted';
    case Updated = 'updated';
    case Approved = 'approved';
    case Rejected = 'rejected';
    case ModificationRequested = 'modification_requested';
    case Resubmitted = 'resubmitted';
    case Cancelled = 'cancelled';
    case CancellationRequested = 'cancellation_requested';
    case CancellationRejected = 'cancellation_rejected';
    case BalanceDeducted = 'balance_deducted';
    case BalanceRestored = 'balance_restored';

    public function label(): string
    {
        return match ($this) {
            self::Submitted => 'Submitted',
            self::Updated => 'Updated',
            self::Approved => 'Approved',
            self::Rejected => 'Rejected',
            self::ModificationRequested => 'Modification requested',
            self::Resubmitted => 'Resubmitted',
            self::Cancelled => 'Cancelled',
            self::CancellationRequested => 'Cancellation requested',
            self::CancellationRejected => 'Cancellation rejected',
            self::BalanceDeducted => 'Balance deducted',
            self::BalanceRestored => 'Balance restored',
        };
    }

    /** @return array<int, string> */
    public static function values(): array
    {
        return array_map(fn (self $c) => $c->value, self::cases());
    }
}
