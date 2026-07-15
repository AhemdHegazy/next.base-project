<?php

namespace App\Domain\Questions\Actions;

use App\Models\Question;

class CreateQuestion
{
    public function execute(array $data): Question
    {
        $options = $data['options'] ?? [];
        unset($data['options']);

        $data['type']  = 'single_choice';
        // Per assessment AND domain — the domain is shared, so ordering by it alone
        // would number this question after every other assessment's.
        $data['order'] = Question::where('assessment_id', $data['assessment_id'])
            ->where('category_id', $data['category_id'])
            ->max('order') + 1;

        $question = Question::create($data);

        foreach ($options as $index => $opt) {
            $question->options()->create([
                'question_id' => $question->id,
                'text_ar'     => $opt['text_ar'],
                'text_en'     => $opt['text_en'] ?? null,
                'weight'      => $opt['weight'] ?? 0,
                'type'        => $opt['type'] ?? null,
                'order'       => $index,
            ]);
        }

        return $question->load(['options', 'skill', 'level']);
    }
}
