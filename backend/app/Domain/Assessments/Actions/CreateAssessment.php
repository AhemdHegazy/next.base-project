<?php

namespace App\Domain\Assessments\Actions;

use App\Models\Assessment;

class CreateAssessment
{
    public function execute(array $data): Assessment
    {
        return Assessment::create($data);
    }
}
