<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Admin-managed lifecycle status for a project (mirrors {@see TaskStatus}).
 *
 * Replaces the old `App\Enums\ProjectStatus` two-value enum
 * (active/archived). The active/archived distinction is now expressed
 * via the `is_terminal` flag: a non-terminal status means "active",
 * a terminal status means "archived/closed".
 */
class ProjectStatus extends Model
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

    public function projects(): HasMany
    {
        return $this->hasMany(Project::class, 'project_status_id');
    }

    public function scopeOrdered(Builder $query): Builder
    {
        return $query->orderBy('order');
    }
}
