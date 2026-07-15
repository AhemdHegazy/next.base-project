<?php

namespace App\Domain\Questions\Actions;

use App\Models\Question;

class DuplicateQuestion
{
    public function execute(Question $question): Question
    {
        $clone = $question->replicate();
        // Scoped to the same assessment + domain as the original (see CreateQuestion).
        $clone->order = Question::where('assessment_id', $question->assessment_id)
            ->where('category_id', $question->category_id)
            ->max('order') + 1;
        $clone->save();

        foreach ($question->options as $option) {
            $clone->options()->create($option->only(['text_ar', 'text_en', 'weight', 'type', 'order']));
        }

        return $clone->load(['options', 'skill', 'level']);
    }
}
