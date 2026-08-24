<?php

namespace App\Models;

use App\Enums\TaskRaciRole;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TaskAssignment extends Model
{
    use HasUuids;

    protected $fillable = [
        'task_id',
        'employee_id',
        'raci_role',
        'completed_at',
        'completed_by_user_id',
    ];

    protected $casts = [
        'raci_role'    => TaskRaciRole::class,
        'completed_at' => 'datetime',
    ];

    /** This holder has finished their part of the RACI stage. */
    public function isComplete(): bool
    {
        return $this->completed_at !== null;
    }

    public function task(): BelongsTo
    {
        return $this->belongsTo(Task::class);
    }

    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class);
    }

    public function completedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'completed_by_user_id');
    }
}
