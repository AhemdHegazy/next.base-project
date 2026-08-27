<?php

namespace App\Models;

use App\Enums\TaskRaciRole;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class TaskStatus extends Model
{
    use HasFactory;
    use HasUuids;

    protected $fillable = [
        'name',
        'color',
        'order',
        'is_default',
        'is_terminal',
        'shows_overdue_badge',
        'requires_responsible',
        'requires_accountable',
        'requires_consulted',
        'requires_informed',
        'requires_due_date',
    ];

    protected $attributes = [
        'shows_overdue_badge' => true,
    ];

    protected $casts = [
        'is_default'            => 'boolean',
        'is_terminal'           => 'boolean',
        'shows_overdue_badge'   => 'boolean',
        'requires_responsible'  => 'boolean',
        'requires_accountable'  => 'boolean',
        'requires_consulted'    => 'boolean',
        'requires_informed'     => 'boolean',
        'requires_due_date'     => 'boolean',
        'order'                 => 'integer',
    ];

    public function requiresRole(TaskRaciRole $role): bool
    {
        return match ($role) {
            TaskRaciRole::Responsible => (bool) $this->requires_responsible,
            TaskRaciRole::Accountable => (bool) $this->requires_accountable,
            TaskRaciRole::Consulted   => (bool) $this->requires_consulted,
            TaskRaciRole::Informed    => (bool) $this->requires_informed,
        };
    }

    public function tasks(): HasMany
    {
        return $this->hasMany(Task::class, 'task_status_id');
    }

    public function scopeOrdered(Builder $query): Builder
    {
        return $query->orderBy('order');
    }
}
