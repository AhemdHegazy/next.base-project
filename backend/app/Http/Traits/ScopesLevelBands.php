<?php

namespace App\Http\Traits;

use App\Models\Level;
use Illuminate\Database\Eloquent\Builder;

/**
 * Shared scope handling for the level form requests.
 *
 * A level belongs to exactly one owner — an assessment, a domain or a skill —
 * and only bands competing for the same scores *within that owner* can conflict.
 * The overlap guard used to be global, which made a second set of bands
 * impossible to create at all.
 */
trait ScopesLevelBands
{
    /** Falls back to the level being edited when the payload omits `type`. */
    protected function levelType(): string
    {
        $type = $this->input('type') ?? $this->route('level')?->type;

        return in_array($type, Level::TYPES, true) ? $type : 'assessment';
    }

    protected function levelOwnerId(): ?int
    {
        $column = Level::OWNER_COLUMNS[$this->levelType()];
        $value  = $this->has($column) ? $this->input($column) : $this->route('level')?->{$column};

        return $value === null || $value === '' ? null : (int) $value;
    }

    protected function overlappingBands(int $min, int $max): Builder
    {
        $column  = Level::OWNER_COLUMNS[$this->levelType()];
        $ownerId = $this->levelOwnerId();

        return Level::query()
            ->where('type', $this->levelType())
            ->when(
                $ownerId === null,
                fn (Builder $q) => $q->whereNull($column),
                fn (Builder $q) => $q->where($column, $ownerId),
            )
            ->where('min_score', '<=', $max)
            ->where('max_score', '>=', $min);
    }

    /**
     * Drops the owner ids that don't belong to the submitted type, so switching
     * a level's type in the admin dialog can't leave a stale id behind.
     */
    protected function prepareForValidation(): void
    {
        $keep = Level::OWNER_COLUMNS[$this->levelType()];

        $this->merge(array_fill_keys(
            array_values(array_diff(Level::OWNER_COLUMNS, [$keep])),
            null,
        ));
    }
}
