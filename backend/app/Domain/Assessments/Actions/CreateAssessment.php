<?php

namespace App\Domain\Assessments\Actions;

use App\Domain\Assessments\DefaultAssessmentOptions;
use App\Domain\Levels\Actions\GenerateDefaultLevels;
use App\Models\Assessment;
use App\Models\Option;
use Illuminate\Support\Facades\DB;

class CreateAssessment
{
    public function __construct(private readonly GenerateDefaultLevels $generateLevels)
    {
    }

    /**
     * A new assessment starts with the standard five-point answer scale and the
     * standard three score bands already in place — questions fall back to their
     * assessment's options, and an attempt with no bands gets no level on its
     * result, so without both the assessment is unusable until an admin types
     * them all by hand.
     *
     * DuplicateAssessment deliberately does not go through here: it copies the
     * source's own options and bands instead, which would otherwise be doubled
     * up or would discard the source's edits.
     */
    public function execute(array $data): Assessment
    {
        return DB::transaction(function () use ($data) {
            $assessment = Assessment::create($data);

            // Bulk insert rather than Option::create() in a loop: these are system
            // defaults, and ten activity-log entries per assessment is just noise.
            Option::insert(DefaultAssessmentOptions::rowsFor($assessment->id));

            $this->generateLevels->execute('assessment', $assessment->id);

            return $assessment;
        });
    }
}
