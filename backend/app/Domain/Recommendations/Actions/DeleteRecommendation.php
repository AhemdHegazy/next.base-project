<?php

namespace App\Domain\Recommendations\Actions;

use App\Models\Recommendation;

class DeleteRecommendation
{
    public function execute(Recommendation $recommendation): void
    {
        $recommendation->delete();
    }
}
