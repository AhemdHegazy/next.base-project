<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One slice of a timesheet day-cell's hours assigned to a single task.
 *
 * @property string $id
 * @property string $timesheet_entry_id
 * @property string $task_id
 * @property float $hours
 * @property string|null $notes
 *
 * @property-read TimesheetEntry $entry
 * @property-read Task $task
 */
class TimesheetEntryTaskAllocation extends Model
{
    use HasFactory;
    use HasUuids;

    protected $fillable = [
        'timesheet_entry_id',
        'task_id',
        'hours',
        'notes',
    ];

    protected function casts(): array
    {
        return [
            'hours' => 'float',
        ];
    }

    public function entry(): BelongsTo
    {
        return $this->belongsTo(TimesheetEntry::class, 'timesheet_entry_id');
    }

    public function task(): BelongsTo
    {
        return $this->belongsTo(Task::class);
    }
}
