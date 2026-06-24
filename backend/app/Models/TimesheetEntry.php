<?php

namespace App\Models;

use App\Enums\NonBillableCategory;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

/**
 * @property string $id
 * @property string $timesheet_id
 * @property string|null $project_id
 * @property Carbon $work_date
 * @property float $hours
 * @property float $overtime_hours
 * @property bool $is_billable
 * @property NonBillableCategory|null $non_billable_category
 * @property string|null $notes
 *
 * @property-read Timesheet $timesheet
 * @property-read Project|null $project
 * @property-read \Illuminate\Database\Eloquent\Collection<int, TimesheetEntryTaskAllocation> $taskAllocations
 */
class TimesheetEntry extends Model
{
    use HasFactory;

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'timesheet_id',
        'project_id',
        'work_date',
        'hours',
        'overtime_hours',
        'is_billable',
        'non_billable_category',
        'notes',
    ];

    protected function casts(): array
    {
        return [
            'work_date' => 'date',
            'hours' => 'float',
            'overtime_hours' => 'float',
            'is_billable' => 'boolean',
            'non_billable_category' => NonBillableCategory::class,
        ];
    }

    protected static function boot(): void
    {
        parent::boot();

        static::creating(function (TimesheetEntry $entry): void {
            if (empty($entry->id)) {
                $entry->id = (string) Str::uuid();
            }
        });
    }

    public function timesheet(): BelongsTo
    {
        return $this->belongsTo(Timesheet::class);
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    /**
     * Per-task hours splits for this day-cell. The cell total equals the
     * sum of these allocations. Cascade-deleted with the entry.
     */
    public function taskAllocations(): HasMany
    {
        return $this->hasMany(TimesheetEntryTaskAllocation::class);
    }
}
