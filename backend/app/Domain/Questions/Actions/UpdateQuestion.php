<?php

namespace App\Domain\Questions\Actions;

use App\Models\Question;

class UpdateQuestion
{
    public function execute(Question $question, array $data): Question
    {
        $options = $data['options'] ?? null;
        unset($data['options']);

        $question->update($data);

        if ($options !== null) {
            $question->options()->delete();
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
        }

        return $question->fresh(['options', 'skill', 'level']);
    }
}
