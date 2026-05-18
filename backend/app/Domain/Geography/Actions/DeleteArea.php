<?php

namespace App\Domain\Geography\Actions;

use App\Models\Area;

class DeleteArea
{
    public function execute(Area $area): void
    {
        abort_if(
            $area->departments()->exists(),
            422,
            'Cannot delete area with existing departments.'
        );

        $area->delete();
    }
}
