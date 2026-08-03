<?php

namespace App\Domain\Levels;

use RuntimeException;

/**
 * Thrown when default bands are generated onto a scope that already has some.
 *
 * Generating into an occupied scope would write ranges overlapping the existing
 * ones, which StoreLevelRequest/UpdateLevelRequest reject — leaving rows the
 * admin can see but can no longer edit.
 */
class LevelBandsAlreadyExist extends RuntimeException
{
    public function __construct(string $type, int $ownerId)
    {
        parent::__construct("Level bands already exist for {$type} #{$ownerId}.");
    }
}
