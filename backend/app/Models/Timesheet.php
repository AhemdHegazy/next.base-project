<?php

namespace App\Models;

use App\Enums\TimesheetStatus;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

/**
 * @property string $id
 * @property string $employee_id
 * @property Carbon $week_start_date
 * @property Carbon $week_end_date
 * @property int $month
 * @property int $year
 * @property TimesheetStatus $status
 * @property float $total_hours
 * @property float $total_overtime
 * @property Carbon|null $submitted_at
 * @property string|null $approved_by
 * @property Carbon|null $approved_at
 * @property string|null $rejection_reason
 *
 * @property-read Employee $employee
 * @property-read User|null $approver
 * @property-read \Illuminate\Database\Eloquent\Collection<int, TimesheetEntry> $entries
 */
class Timesheet extends Model
{
    use HasFactory;

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'employee_id',
        'week_start_date',
        'week_end_date',
        'month',
        'year',
        'status',
        'total_hours',
        'total_overtime',
        'submitted_at',
        'approved_by',
        'approved_at',
        'rejection_reason',
    ];

    protected function casts(): array
    {
        return [
            'week_start_date' => 'date',
            'week_end_date' => 'date',
            'submitted_at' => 'datetime',
            'approved_at' => 'datetime',
            'status' => TimesheetStatus::class,
            'total_hours' => 'float',
            'total_overtime' => 'float',
        ];
    }

    protected static function boot(): void
    {
        parent::boot();

        static::creating(function (Timesheet $timesheet): void {
            if (empty($timesheet->id)) {
                $timesheet->id = (string) Str::uuid();
            }
        });
    }

    // ---------- Relationships ----------

    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class);
    }

    public function approver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approved_by');
    }

    public function entries(): HasMany
    {
        return $this->hasMany(TimesheetEntry::class);
    }

    // ---------- Scopes ----------

    public function scopeForWeek(Builder $query, Carbon $weekStart): Builder
    {
        return $query->whereDate('week_start_date', $weekStart->toDateString());
    }

    public function scopeForMonth(Builder $query, int $year, int $month): Builder
    {
        return $query->where('year', $year)->where('month', $month);
    }

    public function scopeSubmitted(Builder $query): Builder
    {
        return $query->where('status', TimesheetStatus::Submitted->value);
    }

    public function scopeApproved(Builder $query): Builder
    {
        return $query->where('status', TimesheetStatus::Approved->value);
    }

    public function scopePendingApproval(Builder $query): Builder
    {
        return $query->where('status', TimesheetStatus::Submitted->value);
    }

    /**
     * Timesheets that have hours on `$projectId`, plus `filtered_hours` /
     * `filtered_overtime` sums for that project only (not the week total).
     */
    public function scopeMatchingProject(Builder $query, string $projectId): Builder
    {
        return $query->matchingProjects([$projectId]);
    }

    /**
     * Timesheets that have hours on any of `$projectIds`, plus
     * `filtered_hours` / `filtered_overtime` summed across those
     * projects only (not the week total). Empty input matches nothing.
     *
     * @param  list<string>  $projectIds
     */
    public function scopeMatchingProjects(Builder $query, array $projectIds): Builder
    {
        $projectIds = array_values(array_unique(array_filter(
            $projectIds,
            fn (mixed $id): bool => is_string($id) && $id !== '',
        )));

        if ($projectIds === []) {
            return $query->whereRaw('0 = 1');
        }

        return $query
            ->whereHas('entries', fn (Builder $q) => $q->whereIn('project_id', $projectIds))
            ->withSum(
                ['entries as filtered_hours' => fn (Builder $q) => $q->whereIn('project_id', $projectIds)],
                'hours',
            )
            ->withSum(
                ['entries as filtered_overtime' => fn (Builder $q) => $q->whereIn('project_id', $projectIds)],
                'overtime_hours',
            );
    }

    // ---------- Helpers ----------

    public function isEditable(): bool
    {
        return $this->status?->isEditable() ?? false;
    }
}
