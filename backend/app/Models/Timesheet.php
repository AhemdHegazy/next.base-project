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
 * @property Carbon|null $submitted_through
 * @property Carbon|null $approved_through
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
        'submitted_through',
        'approved_through',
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
            'submitted_through' => 'date',
            'approved_through' => 'date',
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

        // A submitted or approved sheet always carries a watermark.
        //
        // Every downstream query now reads `work_date <= submitted_through`
        // (or `<= approved_through`) rather than `status = ...`, so a sheet
        // whose status was set directly, without a watermark, would hold
        // hours that no report or payroll run can see — a NULL comparison
        // matches nothing. Seeders, the dedupe command and a good number of
        // tests write the status straight onto the row, so the invariant
        // lives here rather than at every call site.
        //
        // A missing watermark means "all of it", which is what the status
        // alone used to mean and what the migration backfilled.
        //
        // Scoped to a status change so it can't fight reopen(), which walks
        // the watermarks back while moving status off Approved.
        static::saving(function (Timesheet $timesheet): void {
            if (! $timesheet->isDirty('status')) {
                return;
            }

            if ($timesheet->status === TimesheetStatus::Submitted
                && $timesheet->submitted_through === null) {
                $timesheet->submitted_through = $timesheet->week_end_date;
            }

            if ($timesheet->status === TimesheetStatus::Approved) {
                if ($timesheet->approved_through === null) {
                    $timesheet->approved_through = $timesheet->week_end_date;
                }

                // approved_through <= submitted_through is the model's
                // ordering invariant; approving implies at least that much
                // was submitted.
                if ($timesheet->submitted_through === null
                    || $timesheet->submitted_through->lt($timesheet->approved_through)) {
                    $timesheet->submitted_through = $timesheet->approved_through;
                }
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
    //
    // These filter on workflow state, for review queues and list
    // tabs. They are NOT the "which hours count" filter — that is
    // `work_date <= approved_through`, since a partially approved
    // week carries approved hours under any status.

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

    /**
     * First day of the week still open for editing.
     *
     * Never null: a fully locked sheet returns week_end_date + 1 day, so
     * `date >= openFrom()` is a total answer to "can this day change?".
     */
    public function openFrom(): Carbon
    {
        return $this->submitted_through
            ? $this->submitted_through->copy()->addDay()->startOfDay()
            : $this->week_start_date->copy()->startOfDay();
    }

    /**
     * At least one day in the week is still editable.
     *
     * The sheet-level gate that replaced `isEditable()`. The policy uses it
     * to answer "may this user touch this sheet at all" (a 403); the service
     * still checks each row's date so it can name the locked day (a 422).
     */
    public function hasOpenDays(): bool
    {
        return $this->openFrom()->lte($this->week_end_date->copy()->startOfDay());
    }

    /** Per-day gate. Locked days are always a prefix of the week. */
    public function isDateEditable(Carbon $date): bool
    {
        $day = $date->copy()->startOfDay();

        return $day->gte($this->openFrom())
            && $day->lte($this->week_end_date->copy()->startOfDay());
    }

    /** Some of the week is approved, but not all of it. */
    public function isPartiallyApproved(): bool
    {
        return $this->approved_through !== null
            && $this->approved_through->lt($this->week_end_date);
    }

    /** The whole week is approved — nothing left to log or review. */
    public function isFullyApproved(): bool
    {
        return $this->approved_through !== null
            && $this->approved_through->isSameDay($this->week_end_date);
    }
}
