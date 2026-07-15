<?php

namespace App\Domain\CareerPaths\Actions;

use App\Models\CareerPath;

class CreateCareerPath
{
    public function execute(array $data): CareerPath
    {
        return CareerPath::create($data);
    }
}
