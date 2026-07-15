<?php

namespace App\Domain\CareerPaths\Actions;

use App\Models\CareerPath;

class UpdateCareerPath
{
    public function execute(CareerPath $careerPath, array $data): CareerPath
    {
        $careerPath->update($data);

        return $careerPath->fresh();
    }
}
