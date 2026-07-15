<?php

namespace App\Domain\CareerPaths\Actions;

use App\Models\CareerPath;

class DeleteCareerPath
{
    public function execute(CareerPath $careerPath): void
    {
        $careerPath->delete();
    }
}
