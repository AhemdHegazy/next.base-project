<?php

namespace Database\Seeders;

use App\Domain\Assessments\DefaultAssessmentOptions;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * The seeded assessment's answer scale.
 *
 * Shares its definition with CreateAssessment via DefaultAssessmentOptions, so
 * the seeded assessment and every UI-created one start from the same ten rows.
 */
class AssessmentOptionsSeeder extends Seeder
{
    private const ASSESSMENT_ID = 1;

    public function run(): void
    {
        // `options` has no unique key, so insertOrIgnore would not dedupe — it
        // would silently double the scale on a re-run. Guard on presence instead.
        $exists = DB::table('options')
            ->where('assessment_id', self::ASSESSMENT_ID)
            ->whereNull('category_id')
            ->whereNull('question_id')
            ->exists();

        if ($exists) {
            return;
        }

        DB::table('options')->insert(DefaultAssessmentOptions::rowsFor(self::ASSESSMENT_ID));
    }
}
