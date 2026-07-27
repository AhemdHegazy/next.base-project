<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

/**
 * Append-only audit entry for a manual balance edit. Written by
 * LeaveBalanceService::adjust() in the same transaction as the edit.
 *
 * @property string $id
 * @property string $balance_id
 * @property string|null $actor_id
 * @property array $old_values
 * @property array $new_values
 * @property string $reason
 */
class LeaveBalanceAdjustment extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    public const UPDATED_AT = null;

    protected $fillable = [
        'balance_id',
        'actor_id',
        'old_values',
        'new_values',
        'reason',
        'created_at',
    ];

    protected function casts(): array
    {
        return [
            'old_values' => 'array',
            'new_values' => 'array',
            'created_at' => 'datetime',
        ];
    }

    protected static function boot(): void
    {
        parent::boot();

        static::creating(function (LeaveBalanceAdjustment $adjustment): void {
            if (empty($adjustment->id)) {
                $adjustment->id = (string) Str::uuid();
            }
            if (empty($adjustment->created_at)) {
                $adjustment->created_at = now();
            }
        });
    }

    public function balance(): BelongsTo
    {
        return $this->belongsTo(EmployeeLeaveBalance::class, 'balance_id');
    }

    public function actor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'actor_id');
    }
}
