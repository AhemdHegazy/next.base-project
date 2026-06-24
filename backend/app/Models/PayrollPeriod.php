<?php

namespace App\Models;

use App\Enums\PayrollPeriodStatus;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

/**
 * @property string               $id
 * @property string               $period_start
 * @property string               $period_end
 * @property int                  $payday
 * @property PayrollPeriodStatus  $status
 * @property string|null          $paid_at
 * @property string|null          $paid_by
 * @property string|null          $generated_by
 */
class PayrollPeriod extends Model
{
    use HasFactory;

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'period_start',
        'period_end',
        'payday',
        'status',
        'paid_at',
        'paid_by',
        'generated_by',
    ];

    protected function casts(): array
    {
        return [
            'period_start' => 'date',
            'period_end' => 'date',
            'payday' => 'integer',
            'status' => PayrollPeriodStatus::class,
            'paid_at' => 'datetime',
        ];
    }

    protected static function boot(): void
    {
        parent::boot();

        static::creating(function (PayrollPeriod $period): void {
            if (empty($period->id)) {
                $period->id = (string) Str::uuid();
            }
        });
    }

    public function slips(): HasMany
    {
        return $this->hasMany(SalarySlip::class);
    }

    public function paidBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'paid_by');
    }

    public function generatedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'generated_by');
    }

    public function isPaid(): bool
    {
        return $this->status === PayrollPeriodStatus::Paid;
    }
}
