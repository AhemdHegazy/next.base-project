<?php

namespace App\Models;

use App\Enums\TaskRaciRole;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Task extends Model
{
    use HasFactory;
    use HasUuids;
    use SoftDeletes;

    protected $fillable = [
        'project_id',
        'title',
        'description',
        'task_status_id',
        'due_date',
        'reporter_user_id',
        'order',
        'current_raci_role',
        'chain_completed_at',
    ];

    protected $casts = [
        'due_date'           => 'date',
        'order'              => 'integer',
        'current_raci_role'  => TaskRaciRole::class,
        'chain_completed_at' => 'datetime',
    ];

    /** The RACI chain has run to its end — nobody is holding this task. */
    public function chainIsFinished(): bool
    {
        return $this->chain_completed_at !== null;
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function status(): BelongsTo
    {
        return $this->belongsTo(TaskStatus::class, 'task_status_id');
    }

    public function reporter(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reporter_user_id');
    }

    public function assignments(): HasMany
    {
        return $this->hasMany(TaskAssignment::class);
    }

    public function attachments(): HasMany
    {
        return $this->hasMany(TaskAttachment::class);
    }

    public function comments(): HasMany
    {
        return $this->hasMany(TaskComment::class);
    }

    /**
     * Timesheet hour slices logged against this task. Summed into the
     * `logged_hours` rollup exposed on TaskResource. Not denormalised
     * onto the table — the aggregate is cheap and always correct.
     */
    public function timeAllocations(): HasMany
    {
        return $this->hasMany(TimesheetEntryTaskAllocation::class);
    }

    public function isAssignedEmployee(string $employeeId): bool
    {
        return $this->assignments()->where('employee_id', $employeeId)->exists();
    }

    public function scopeForUser(Builder $query, User $user): Builder
    {
        if ($user->isAdmin()) {
            return $query;
        }

        $employeeId = $user->employee?->id;

        if ($user->isManager() && $employeeId) {
            // Led projects (PM pivot) OR roster membership — managers log
            // their own timesheet hours on projects they're assigned to
            // even when they aren't the PM, and the task picker needs
            // every task on those projects.
            return $query->whereHas('project', function (Builder $q) use ($employeeId): void {
                $q->where(function (Builder $inner) use ($employeeId): void {
                    $inner->managedBy($employeeId)
                        ->orWhereHas(
                            'employees',
                            fn (Builder $e) => $e->where('employees.id', $employeeId),
                        );
                });
            });
        }

        // Engineer: tasks where they hold any RACI role OR that they created.
        if ($employeeId) {
            return $query->where(function (Builder $q) use ($employeeId, $user): void {
                $q->whereHas('assignments', function (Builder $sub) use ($employeeId): void {
                    $sub->where('employee_id', $employeeId);
                })->orWhere('reporter_user_id', $user->id);
            });
        }

        // Engineer without an employee record can still see their own tasks.
        return $query->where('reporter_user_id', $user->id);
    }
}
