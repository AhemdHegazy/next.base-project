<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

/**
 * @property string $id
 * @property float $standard_hours_per_day
 * @property int $standard_working_days_per_month
 * @property float $overtime_multiplier
 * @property string|null $updated_by
 */
class WorkRule extends Model
{
    use HasFactory;

    protected $table = 'work_rules';

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'standard_hours_per_day',
        'standard_working_days_per_month',
        'overtime_multiplier',
        'updated_by',
    ];

    protected function casts(): array
    {
        return [
            'standard_hours_per_day' => 'float',
            'standard_working_days_per_month' => 'integer',
            'overtime_multiplier' => 'float',
        ];
    }

    protected static function boot(): void
    {
        parent::boot();

        static::creating(function (WorkRule $rule): void {
            if (empty($rule->id)) {
                $rule->id = (string) Str::uuid();
            }
        });
    }

    public function lastUpdatedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by');
    }
}
