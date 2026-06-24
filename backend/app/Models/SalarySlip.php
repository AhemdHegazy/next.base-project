<?php

namespace App\Models;

use App\Enums\SalarySlipStatus;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

/**
 * @property string            $id
 * @property string            $payroll_period_id
 * @property string            $employee_id
 * @property int               $hourly_rate_piasters
 * @property float             $overtime_multiplier
 * @property float             $regular_hours
 * @property float             $overtime_hours
 * @property int               $regular_pay_piasters
 * @property int               $overtime_pay_piasters
 * @property int               $total_pay_piasters
 * @property SalarySlipStatus  $status
 * @property string|null       $paid_at
 * @property string|null       $paid_by
 * @property string|null       $notes
 */
class SalarySlip extends Model
{
    use HasFactory;

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'payroll_period_id',
        'employee_id',
        'hourly_rate_piasters',
        'overtime_multiplier',
        'regular_hours',
        'overtime_hours',
        'regular_pay_piasters',
        'overtime_pay_piasters',
        'total_pay_piasters',
        'status',
        'paid_at',
        'paid_by',
        'notes',
    ];

    protected function casts(): array
    {
        return [
            'hourly_rate_piasters' => 'integer',
            'regular_pay_piasters' => 'integer',
            'overtime_pay_piasters' => 'integer',
            'total_pay_piasters' => 'integer',
            'regular_hours' => 'float',
            'overtime_hours' => 'float',
            'overtime_multiplier' => 'float',
            'status' => SalarySlipStatus::class,
            'paid_at' => 'datetime',
        ];
    }

    protected static function boot(): void
    {
        parent::boot();

        static::creating(function (SalarySlip $slip): void {
            if (empty($slip->id)) {
                $slip->id = (string) Str::uuid();
            }
        });
    }

    public function period(): BelongsTo
    {
        return $this->belongsTo(PayrollPeriod::class, 'payroll_period_id');
    }

    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class);
    }

    public function lines(): HasMany
    {
        return $this->hasMany(SalarySlipLine::class);
    }

    public function paidBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'paid_by');
    }

    public function isPaid(): bool
    {
        return $this->status === SalarySlipStatus::Paid;
    }
}
