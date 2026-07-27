<?php

namespace App\Enums;

/**
 * Workflow states for a leave request.
 *
 *   pending ─────────────► approved / rejected
 *      │  ▲                     │
 *      ▼  │(edit keeps pending) ▼
 *   modification_requested  cancellation_requested ─► cancelled
 *      │                        │ (cancel rejected) ─► approved
 *      ▼
 *   resubmitted ──────────► approved / rejected / modification_requested
 *
 * pending / modification_requested / resubmitted can also be cancelled
 * directly by the owner.
 */
enum LeaveRequestStatus: string
{
    case Pending = 'pending';
    case ModificationRequested = 'modification_requested';
    case Resubmitted = 'resubmitted';
    case Approved = 'approved';
    case Rejected = 'rejected';
    case Cancelled = 'cancelled';
    case CancellationRequested = 'cancellation_requested';

    public function label(): string
    {
        return match ($this) {
            self::Pending => 'Pending',
            self::ModificationRequested => 'Modification requested',
            self::Resubmitted => 'Resubmitted',
            self::Approved => 'Approved',
            self::Rejected => 'Rejected',
            self::Cancelled => 'Cancelled',
            self::CancellationRequested => 'Cancellation requested',
        };
    }

    /** A reviewer can approve / reject / request changes in this state. */
    public function isReviewable(): bool
    {
        return $this === self::Pending || $this === self::Resubmitted;
    }

    /** The owner can edit fields in this state (edit keeps `pending`, resubmit clears `modification_requested`). */
    public function isEditableByOwner(): bool
    {
        return $this === self::Pending || $this === self::ModificationRequested;
    }

    /** The owner can cancel outright (no approval needed) in this state. */
    public function isDirectlyCancellable(): bool
    {
        return in_array($this, [self::Pending, self::ModificationRequested, self::Resubmitted], true);
    }

    /** States that hold a `pending_days` reservation on the balance. */
    public function holdsPendingReservation(): bool
    {
        return in_array($this, [self::Pending, self::ModificationRequested, self::Resubmitted], true);
    }

    /**
     * States that block a new overlapping request for the same employee.
     * Rejected and cancelled requests never block.
     *
     * @return array<int, string>
     */
    public static function activeValues(): array
    {
        return [
            self::Pending->value,
            self::ModificationRequested->value,
            self::Resubmitted->value,
            self::Approved->value,
            self::CancellationRequested->value,
        ];
    }

    /** @return array<int, string> */
    public static function values(): array
    {
        return array_map(fn (self $c) => $c->value, self::cases());
    }
}
