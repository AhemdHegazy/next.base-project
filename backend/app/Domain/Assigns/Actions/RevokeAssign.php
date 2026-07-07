<?php

namespace App\Domain\Assigns\Actions;

use App\Models\Assign;

class RevokeAssign
{
    public function execute(Assign $assign): Assign
    {
        $assign->update([
            'is_active' => false,
            'ends_at'   => now(),
        ]);
        return $assign->fresh();
    }
}
