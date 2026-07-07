<?php

namespace App\Domain\Assessments\Actions;

use App\Models\Assessment;

class ToggleAssessmentStatus
{
    public function execute(Assessment $assessment, bool $active): Assessment
    {
        $assessment->update(['is_active' => $active]);
        return $assessment->fresh();
    }
}
