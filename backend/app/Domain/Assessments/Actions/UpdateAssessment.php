<?php

namespace App\Domain\Assessments\Actions;

use App\Models\Assessment;
use Illuminate\Support\Str;

class UpdateAssessment
{
    public function execute(Assessment $assessment, array $data): Assessment
    {
        if (array_key_exists('title_en', $data)) {
            $data['slug'] = Str::slug($data['title_en']);
        }
        $assessment->update($data);
        return $assessment->fresh();
    }
}
