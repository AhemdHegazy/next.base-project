<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

/**
 * Per-(employee, leave type, year) balance ledger.
 *
 * The available figure is DERIVED (see `available_days` accessor) —
 * only the five component columns are stored, and they are mutated
 * exclusively by LeaveBalanceService inside row-locked transactions.
 *
 * @property string $id
 * @property string $employee_id
 * @property string $leave_type_id
 * @property int $year
 * @property float $allocated_days
 * @property float $carried_forward_days
 * @property float $adjustment_days   Signed manual correction total.
 * @property float $used_days
 * @property float $pending_days      Reserved by not-yet-decided requests.
 */
class EmployeeLeaveBalance extends Model
{
    use HasFactory;

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'employee_id',
        'leave_type_id',
        'year',
        'allocated_days',
        'carried_forward_days',
        'adjustment_days',
        'used_days',
        'pending_days',
    ];

    protected function casts(): array
    {
        return [
            'year' => 'integer',
            'allocated_days' => 'float',
            'carried_forward_days' => 'float',
            'adjustment_days' => 'float',
            'used_days' => 'float',
            'pending_days' => 'float',
        ];
    }

    protected static function boot(): void
    {
        parent::boot();

        static::creating(function (EmployeeLeaveBalance $balance): void {
            if (empty($balance->id)) {
                $balance->id = (string) Str::uuid();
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

    public function adjustments(): HasMany
    {
        return $this->hasMany(LeaveBalanceAdjustment::class, 'balance_id');
    }

    // ---------- Scopes ----------

    public function scopeForYear(Builder $query, int $year): Builder
    {
        return $query->where('year', $year);
    }

    // ---------- Accessors ----------

    /** allocated + carried forward + adjustments − used − pending. */
    public function getAvailableDaysAttribute(): float
    {
        return round(
            $this->allocated_days
            + $this->carried_forward_days
            + $this->adjustment_days
            - $this->used_days
            - $this->pending_days,
            2
        );
    }

    /** Total entitlement before any consumption. */
    public function getTotalEntitlementAttribute(): float
    {
        return round($this->allocated_days + $this->carried_forward_days + $this->adjustment_days, 2);
    }
}
