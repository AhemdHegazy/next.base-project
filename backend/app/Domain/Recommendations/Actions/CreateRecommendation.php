<?php

namespace App\Domain\Recommendations\Actions;

use App\Models\Recommendation;

class CreateRecommendation
{
    public function execute(array $data): Recommendation
    {
        return Recommendation::create($data);
    }
}
