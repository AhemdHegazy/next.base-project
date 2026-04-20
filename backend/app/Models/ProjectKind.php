<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

/**
 * @property string $id
 * @property string $code
 * @property string $name
 * @property string|null $name_ar
 * @property bool   $is_active
 * @property int    $sort_order
 *
 * Replaces the old `App\Enums\ProjectKind` (C/T) cases with a real
 * table. `code` is kept so existing data and reports that print a
 * short letter next to a project still work.
 */
class ProjectKind extends Model
{
    use HasFactory;

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'code',
        'name',
        'name_ar',
        'is_active',
        'sort_order',
    ];

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
            'sort_order' => 'integer',
        ];
    }

    protected static function boot(): void
    {
        parent::boot();

        static::creating(function (ProjectKind $kind): void {
            if (empty($kind->id)) {
                $kind->id = (string) Str::uuid();
            }
        });
    }

    // ---------- Relationships ----------

    public function projects(): HasMany
    {
        return $this->hasMany(Project::class);
    }

    // ---------- Scopes ----------

    public function scopeActive(Builder $query): Builder
    {
        return $query->where('is_active', true);
    }
}
