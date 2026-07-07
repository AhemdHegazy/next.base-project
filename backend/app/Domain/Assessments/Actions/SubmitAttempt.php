<?php

namespace App\Domain\Assessments\Actions;

use App\Domain\Assessments\Services\AssessmentScoringService;
use App\Models\AssessmentAttempt;
use App\Models\Question;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Support\Facades\Response;

class SubmitAttempt
{
    public function execute(AssessmentAttempt $attempt, AssessmentScoringService $scorer): AssessmentAttempt
    {
        if ($attempt->status !== 'in_progress') {
            throw new HttpResponseException(
                Response::json(['success' => false, 'error' => ['message' => 'الاختبار غير قيد التقدم']], 422)
            );
        }

        $attempt->load('assessment.categories');
        $categoryIds = $attempt->assessment->categories()->pluck('id');
        $totalQuestions = Question::whereIn('category_id', $categoryIds)
            ->where('is_active', true)
            ->count();
        $answeredCount = $attempt->answers()->count();

        if ($answeredCount < $totalQuestions) {
            throw new HttpResponseException(
                Response::json([
                    'success' => false,
                    'error'   => ['message' => 'يجب الإجابة على جميع الأسئلة قبل التسليم'],
                ], 422)
            );
        }

        return $scorer->score($attempt);
    }
}
