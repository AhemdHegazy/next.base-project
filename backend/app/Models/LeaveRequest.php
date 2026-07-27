<?php

namespace App\Models;

use App\Enums\LeaveRequestStatus;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Str;

/**
 * A leave request moving through the approval workflow — see
 * App\Enums\LeaveRequestStatus for the state machine and
 * LeaveRequestService / LeaveApprovalService for every mutation path.
 *
 * @property string $id
 * @property string $request_number
 * @property string $employee_id
 * @property string $leave_type_id
 * @property \Carbon\Carbon $start_date
 * @property \Carbon\Carbon $end_date
 * @property bool $start_half_day
 * @property bool $end_half_day
 * @property float $total_days
 * @property array<string, float> $days_by_year
 * @property bool $deducts_balance  Snapshot of the type's deduct_from_balance at submission.
 * @property string $reason
 * @property string|null $attachment_path
 * @property string|null $attachment_name
 * @property string|null $attachment_mime_type
 * @property LeaveRequestStatus $status
 * @property string|null $reviewed_by
 * @property \Carbon\Carbon|null $reviewed_at
 * @property string|null $rejection_reason
 * @property string|null $modification_message
 * @property string|null $employee_response
 * @property string|null $cancellation_reason
 * @property \Carbon\Carbon|null $balance_deducted_at
 * @property \Carbon\Carbon|null $balance_restored_at
 * @property \Carbon\Carbon|null $cancelled_at
 * @property string|null $cancelled_by
 */
class LeaveRequest extends Model
{
    use HasFactory, SoftDeletes;

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'request_number',
        'employee_id',
        'leave_type_id',
        'start_date',
        'end_date',
        'start_half_day',
        'end_half_day',
        'total_days',
        'days_by_year',
        'deducts_balance',
        'reason',
        'attachment_path',
        'attachment_name',
        'attachment_mime_type',
        'status',
        'reviewed_by',
        'reviewed_at',
        'rejection_reason',
        'modification_message',
        'employee_response',
        'cancellation_reason',
        'balance_deducted_at',
        'balance_restored_at',
        'cancelled_at',
        'cancelled_by',
    ];

    protected function casts(): array
    {
        return [
            'start_date' => 'date',
            'end_date' => 'date',
            'start_half_day' => 'boolean',
            'end_half_day' => 'boolean',
            'total_days' => 'float',
            'days_by_year' => 'array',
            'deducts_balance' => 'boolean',
            'status' => LeaveRequestStatus::class,
            'reviewed_at' => 'datetime',
            'balance_deducted_at' => 'datetime',
            'balance_restored_at' => 'datetime',
            'cancelled_at' => 'datetime',
        ];
    }

    protected static function boot(): void
    {
        parent::boot();

        static::creating(function (LeaveRequest $request): void {
            if (empty($request->id)) {
                $request->id = (string) Str::uuid();
            }
        });
    }

    // ---------- Relationships ----------

    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class);
    }

    public function leaveType(): BelongsTo
    {
        return $this->belongsTo(LeaveType::class);
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }

    public function cancelledBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'cancelled_by');
    }

    public function actions(): HasMany
    {
        return $this->hasMany(LeaveRequestAction::class)->orderBy('created_at');
    }

    // ---------- Scopes ----------

    /**
     * Requests that block an overlapping submission for the employee:
     * anything not rejected/cancelled whose date range intersects.
     */
    public function scopeActiveOverlapping(
        Builder $query,
        string $employeeId,
        string $startDate,
        string $endDate,
        ?string $ignoreId = null
    ): Builder {
        return $query
            ->where('employee_id', $employeeId)
            ->whereIn('status', LeaveRequestStatus::activeValues())
            ->where('start_date', '<=', $endDate)
            ->where('end_date', '>=', $startDate)
            ->when($ignoreId, fn (Builder $q) => $q->where('id', '!=', $ignoreId));
    }

    public function scopeWithStatus(Builder $query, string $status): Builder
    {
        return $query->where('status', $status);
    }

    // ---------- Helpers ----------

    /** Per-year split stored at computation time, cast to float values. */
    public function daysByYear(): array
    {
        return array_map(fn ($days) => (float) $days, $this->days_by_year ?? []);
    }
}
