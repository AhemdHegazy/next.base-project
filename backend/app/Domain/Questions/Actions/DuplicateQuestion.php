<?php

namespace App\Domain\Questions\Actions;

use App\Models\Question;

class DuplicateQuestion
{
    public function execute(Question $question): Question
    {
        $clone = $question->replicate();
        $clone->order = Question::where('category_id', $question->category_id)->max('order') + 1;
        $clone->save();

        foreach ($question->options as $option) {
            $clone->options()->create($option->only(['text_ar', 'text_en', 'weight', 'type', 'order']));
        }

        return $clone->load(['options', 'skill', 'level']);
    }
}
