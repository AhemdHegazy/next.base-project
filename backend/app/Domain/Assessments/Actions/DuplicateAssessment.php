<?php

namespace App\Domain\Assessments\Actions;

use App\Domain\Levels\Actions\GenerateDefaultLevels;
use App\Models\Assessment;
use App\Models\Option;
use App\Models\Recommendation;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Deep-clone an assessment and its entire content tree under a new title.
 *
 * Copies: the domain LINKS (not the domains — those are global and shared),
 * questions → question options, plus domain-level options, assessment-level
 * options, every recommendation (assessment- and domain-level), and the
 * assessment's own score bands. Does NOT
 * copy assigns (assignments) or attempts/scores.
 *
 * All scalar columns are preserved via Eloquent's replicate() — which excludes
 * the primary key and timestamps — so order/weight/type and any future column
 * are carried over automatically. Only the owning foreign keys are remapped:
 * every clone gets the new assessment_id and keeps its category_id.
 */
class DuplicateAssessment
{
    public function __construct(private readonly GenerateDefaultLevels $generateLevels)
    {
    }

    public function execute(Assessment $source, array $data): Assessment
    {
        return DB::transaction(function () use ($source, $data) {
            // 1. Clone the assessment itself under a fresh, unique slug.
            $copy = $this->replicateAssessment($source, $data);

            // Load the full source tree once to avoid N+1 while cloning.
            $source->load([
                'categories',
                'questions.options',
                'options',
                'recommendations',
                'levels',
            ]);

            // 2. Domain links. The domains themselves are global and shared — cloning
            //    them is what produced the duplicate-name rows this model replaced.
            $copy->categories()->attach($source->categories->pluck('id'));

            // 3. Questions → question options. category_id is kept as-is (the domain is
            //    shared); only the owning assessment changes.
            foreach ($source->questions as $question) {
                $newQuestion = $question->replicate(); // keeps category_id / skill_id / level_id
                $newQuestion->assessment_id = $copy->id;
                $newQuestion->save();

                foreach ($question->options as $option) {
                    $newOption = $option->replicate();
                    $newOption->question_id = $newQuestion->id;
                    $newOption->save();
                }
            }

            // 4. Domain-level options & recommendations: same domain, new assessment.
            //    Both relations are filtered to this assessment's rows, so a sibling's
            //    rows in the same (shared) domain are not swept up.
            foreach ($this->categoryScoped(Option::class, $source->id) as $option) {
                $newOption = $option->replicate();
                $newOption->assessment_id = $copy->id;
                $newOption->save();
            }

            foreach ($this->categoryScoped(Recommendation::class, $source->id) as $recommendation) {
                $newRecommendation = $recommendation->replicate(); // keeps category_id / skill_id / level_id
                $newRecommendation->assessment_id = $copy->id;
                $newRecommendation->save();
            }

            // 5. Assessment-level options. The relation excludes domain- and
            //    question-scoped rows, which steps 3-4 already handled.
            foreach ($source->options as $option) {
                $newOption = $option->replicate();
                $newOption->assessment_id = $copy->id;
                $newOption->save();
            }

            // 6. Assessment-level recommendations (the relation excludes domain-scoped rows).
            foreach ($source->recommendations as $recommendation) {
                $newRecommendation = $recommendation->replicate();
                $newRecommendation->assessment_id = $copy->id;
                $newRecommendation->save();
            }

            // 7. Score bands. Copied rather than regenerated so an admin's edits
            //    survive the duplicate, matching how options and recommendations
            //    are handled above. The relation is filtered to type='assessment',
            //    so the domain bands — which are keyed by category_id and shared
            //    across every assessment — are correctly left alone.
            foreach ($source->levels as $level) {
                $newLevel = $level->replicate();
                $newLevel->assessment_id = $copy->id;
                $newLevel->save();
            }

            // A source with no bands of its own would otherwise leave the copy
            // without any either.
            if ($source->levels->isEmpty()) {
                $this->generateLevels->execute('assessment', $copy->id);
            }

            return $copy;
        });
    }

    /**
     * This assessment's domain-scoped rows of the given model.
     *
     * @param  class-string<\Illuminate\Database\Eloquent\Model>  $model
     * @return \Illuminate\Database\Eloquent\Collection<int, \Illuminate\Database\Eloquent\Model>
     */
    private function categoryScoped(string $model, int $assessmentId)
    {
        return $model::query()
            ->where('assessment_id', $assessmentId)
            ->whereNotNull('category_id')
            ->get();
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
