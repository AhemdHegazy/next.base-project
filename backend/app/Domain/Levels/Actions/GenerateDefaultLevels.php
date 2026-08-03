<?php

namespace App\Domain\Levels\Actions;

use App\Domain\Levels\DefaultLevelBands;
use App\Domain\Levels\LevelBandsAlreadyExist;
use App\Models\Level;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;

/**
 * Seed the standard three bands onto one scope.
 *
 * Called on assessment create and duplicate, and from POST /admin/levels/generate
 * for the two admin pages. Skills are not generatable — see DefaultLevelBands.
 */
class GenerateDefaultLevels
{
    /**
     * @return Collection<int, Level>  the created bands, ordered by min_score
     *
     * @throws LevelBandsAlreadyExist
     */
    public function execute(string $type, int $ownerId): Collection
    {
        if ($this->existsFor($type, $ownerId)) {
            throw new LevelBandsAlreadyExist($type, $ownerId);
        }

        // Bulk insert rather than Level::create() in a loop: these are system
        // defaults, and three activity-log entries per scope is just noise.
        // Same reasoning CreateAssessment gives for the default answer options.
        Level::insert(DefaultLevelBands::rowsFor($type, $ownerId));

        return $this->scope($type, $ownerId)->orderBy('min_score')->get();
    }

    public function existsFor(string $type, int $ownerId): bool
    {
        return $this->scope($type, $ownerId)->exists();
    }

    /** @return Builder<Level> */
    private function scope(string $type, int $ownerId): Builder
    {
        return Level::query()
            ->where('type', $type)
            ->where(Level::OWNER_COLUMNS[$type], $ownerId);
    }
}
