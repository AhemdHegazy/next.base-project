<?php

namespace App\Domain\Geography\Actions;

use App\Models\Area;

class UpdateArea
{
    public function execute(Area $area, array $data): Area
    {
        $area->update($data);
        return $area->fresh();
    }
}
