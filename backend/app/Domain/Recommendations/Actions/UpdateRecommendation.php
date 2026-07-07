<?php

namespace App\Domain\Recommendations\Actions;

use App\Models\Recommendation;

class UpdateRecommendation
{
    public function execute(Recommendation $recommendation, array $data): Recommendation
    {
        $recommendation->update($data);
        return $recommendation->fresh();
    }
}
