<?php

namespace App\Domain\Assessments\Actions;

use App\Models\Assessment;
use Illuminate\Support\Str;

class UpdateAssessment
{
    public function execute(Assessment $assessment, array $data): Assessment
    {
        if (array_key_exists('title_en', $data)) {
            // Arabic-only titles slug to '', and assessments.slug is UNIQUE —
            // go through the model's de-duplicating helper rather than Str::slug.
            $data['slug'] = Assessment::uniqueSlug($data['title_en'], $assessment->id);
        }
        $assessment->update($data);
        return $assessment->fresh();
    }
}
