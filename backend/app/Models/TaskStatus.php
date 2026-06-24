<?php

namespace App\Models;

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
    ];

    protected $casts = [
        'is_default'  => 'boolean',
        'is_terminal' => 'boolean',
        'order'       => 'integer',
    ];

    public function tasks(): HasMany
    {
        return $this->hasMany(Task::class, 'task_status_id');
    }

    public function scopeOrdered(Builder $query): Builder
    {
        return $query->orderBy('order');
    }
}
