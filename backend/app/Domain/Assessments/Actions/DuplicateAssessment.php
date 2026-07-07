<?php

namespace App\Domain\Assessments\Actions;

use App\Models\Assessment;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Deep-clone an assessment and its entire content tree under a new title.
 *
 * Copies: categories → questions → question options, plus category-level
 * options, assessment-level options, and every recommendation (assessment-
 * and category-level). Does NOT copy assigns (assignments) or attempts/scores.
 *
 * All scalar columns are preserved via Eloquent's replicate() — which excludes
 * the primary key and timestamps — so order/weight/type and any future column
 * are carried over automatically. Only the owning foreign keys are remapped.
 */
class DuplicateAssessment
{
    public function execute(Assessment $source, array $data): Assessment
    {
        return DB::transaction(function () use ($source, $data) {
            // 1. Clone the assessment itself under a fresh, unique slug.
            $copy = $this->replicateAssessment($source, $data);

            // Load the full source tree once to avoid N+1 while cloning.
            $source->load([
                'categories.questions.options',
                'categories.options',
                'categories.recommendations',
                'options',
                'recommendations',
            ]);

            // 2. Categories → questions → options, plus per-category options & recommendations.
            foreach ($source->categories as $category) {
                $newCategory = $category->replicate();
                $newCategory->assessment_id = $copy->id;
                $newCategory->save();

                foreach ($category->questions as $question) {
                    $newQuestion = $question->replicate(); // keeps skill_id / level_id
                    $newQuestion->category_id = $newCategory->id;
                    $newQuestion->save();

                    foreach ($question->options as $option) {
                        $newOption = $option->replicate();
                        $newOption->question_id = $newQuestion->id;
                        $newOption->save();
                    }
                }

                foreach ($category->options as $option) {
                    $newOption = $option->replicate();
                    $newOption->category_id = $newCategory->id;
                    $newOption->save();
                }

                foreach ($category->recommendations as $recommendation) {
                    $newRecommendation = $recommendation->replicate(); // keeps skill_id / level_id
                    $newRecommendation->category_id = $newCategory->id;
                    $newRecommendation->save();
                }
            }

            // 3. Assessment-level options (owner = assessment).
            foreach ($source->options as $option) {
                $newOption = $option->replicate();
                $newOption->assessment_id = $copy->id;
                $newOption->save();
            }

            // 4. Assessment-level recommendations.
            foreach ($source->recommendations as $recommendation) {
                $newRecommendation = $recommendation->replicate();
                $newRecommendation->assessment_id = $copy->id;
                $newRecommendation->save();
            }

            return $copy;
        });
    }

    /**
     * Replicate the assessment's scalar columns under the new title and a unique slug
     * derived from title_en (appending -2, -3, … on collision).
     *
     * The exists() pre-check skips slugs already taken; the catch handles the rare
     * TOCTOU race where a concurrent duplicate grabs the same slug between the check
     * and the insert. Retrying the insert in place is safe because MySQL does not abort
     * the surrounding transaction on a duplicate-key error, and this is the first write
     * in the transaction, so no child rows exist yet to leak.
     */
    private function replicateAssessment(Assessment $source, array $data): Assessment
    {
        $base = Str::slug($data['title_en']) ?: 'assessment';

        for ($suffix = 1; $suffix <= 1000; $suffix++) {
            $slug = $suffix === 1 ? $base : "{$base}-{$suffix}";

            if (Assessment::where('slug', $slug)->exists()) {
                continue;
            }

            $copy = $source->replicate(['slug']); // drops id/timestamps + the unique slug
            $copy->title_ar = $data['title_ar'];
            $copy->title_en = $data['title_en'];
            $copy->slug     = $slug;

            try {
                $copy->save();

                return $copy;
            } catch (UniqueConstraintViolationException) {
                // Lost the race for this slug; fall through to the next suffix.
            }
        }

        throw new \RuntimeException('Unable to generate a unique slug for the duplicated assessment.');
    }
}
