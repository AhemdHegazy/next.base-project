<?php

namespace App\Domain\Levels\Actions;

use App\Models\Level;

class CreateLevel
{
    public function execute(array $data): Level
    {
        return Level::create($data);
    }
}
