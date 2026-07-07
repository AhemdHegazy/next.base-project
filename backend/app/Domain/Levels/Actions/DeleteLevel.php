<?php

namespace App\Domain\Levels\Actions;

use App\Models\Level;

class DeleteLevel
{
    public function execute(Level $level): void
    {
        $level->delete();
    }
}
