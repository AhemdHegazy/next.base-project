<?php

namespace App\Models;

use Carbon\Carbon;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

/**
 * @property string    $id
 * @property float     $standard_hours_per_day
 * @property int       $standard_working_days_per_month
 * @property float     $overtime_multiplier
 * @property int[]|null $weekend_days
 * @property int|null  $payday
 * @property string|null $updated_by
 */
class WorkRule extends Model
{
    use HasFactory;

    /**
     * Egyptian default — Friday + Saturday. Used as the fallback when
     * `weekend_days` is null (e.g. just-migrated row that hasn't been
     * touched by an admin yet).
     */
    public const DEFAULT_WEEKEND_DAYS = [5, 6];

    protected $table = 'work_rules';

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'standard_hours_per_day',
        'standard_working_days_per_month',
        'overtime_multiplier',
        'weekend_days',
        'payday',
        'updated_by',
    ];

    protected function casts(): array
    {
        return [
            'standard_hours_per_day' => 'float',
            'standard_working_days_per_month' => 'integer',
            'overtime_multiplier' => 'float',
            'weekend_days' => 'array',
            'payday' => 'integer',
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

    /**
     * Whether the given calendar date falls on a configured weekend day.
     * Weekend days are excluded from the working-day / commitment count;
     * hours logged on them are regular until the month's commitment is
     * filled — they are not overtime by virtue of being a weekend.
     */
    public function isWeekend(Carbon $date): bool
    {
        $days = $this->weekend_days ?? self::DEFAULT_WEEKEND_DAYS;

        return in_array((int) $date->dayOfWeek, $days, true);
    }
}
