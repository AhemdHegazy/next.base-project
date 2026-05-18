<?php

namespace App\Domain\Geography\Actions;

use App\Models\Area;

class CreateArea
{
    public function execute(array $data): Area
    {
        return Area::create($data);
    }
}
