<?php

namespace App\Domain\Assessments\Actions;

use App\Models\AssessmentAttempt;
use App\Models\Option;
use App\Models\Question;
use App\Models\StudentAnswer;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Support\Facades\Response;

class SaveAnswer
{
    public function execute(AssessmentAttempt $attempt, Question $question, Option $option): StudentAnswer
    {
        if ($attempt->status !== 'in_progress') {
            throw new HttpResponseException(
                Response::json(['success' => false, 'error' => ['message' => 'لا يمكن تعديل إجابات اختبار مكتمل']], 422)
            );
        }

        // Question must belong to assessment's categories
        $assessmentCategoryIds = $attempt->assessment->categories()->pluck('id');
        if (! $assessmentCategoryIds->contains($question->category_id)) {
            throw new HttpResponseException(
                Response::json(['success' => false, 'error' => ['message' => 'السؤال لا ينتمي لهذا الاختبار']], 422)
            );
        }

        // Option must belong to the question, or be a shared option inherited from the
        // question's category / assessment (Likert options live at assessment level with
        // question_id = null).
        $optionBelongs = $option->question_id === $question->id
            || ($option->question_id === null && (
                (int) $option->assessment_id === (int) $attempt->assessment_id
                || (int) $option->category_id === (int) $question->category_id
            ));

        if (! $optionBelongs) {
            throw new HttpResponseException(
                Response::json(['success' => false, 'error' => ['message' => 'الخيار لا ينتمي لهذا السؤال']], 422)
            );
        }

        // Likert scoring: points earned = the selected option's weight. For reverse-worded
        // (is_reverse) questions the weight is inverted on the 1..5 scale (effective = 6 − weight),
        // so agreeing strongly ("دائما") with a negative statement yields the minimum contribution.
        $weight       = (int) $option->weight;
        $pointsEarned = $question->is_reverse ? (6 - $weight) : $weight;

        return StudentAnswer::updateOrCreate(
            ['attempt_id' => $attempt->id, 'question_id' => $question->id],
            ['option_id' => $option->id, 'is_correct' => false, 'points_earned' => $pointsEarned]
        );
    }
}
