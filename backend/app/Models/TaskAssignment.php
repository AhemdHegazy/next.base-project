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
    ];

    protected $casts = [
        'raci_role' => TaskRaciRole::class,
    ];

    public function task(): BelongsTo
    {
        return $this->belongsTo(Task::class);
    }

    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class);
    }
}
