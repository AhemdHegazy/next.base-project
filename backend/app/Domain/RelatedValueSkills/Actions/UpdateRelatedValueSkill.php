<?php

namespace App\Domain\RelatedValueSkills\Actions;

use App\Models\RelatedValueSkill;

class UpdateRelatedValueSkill
{
    public function execute(RelatedValueSkill $relatedValueSkill, array $data): RelatedValueSkill
    {
        $relatedValueSkill->update($data);

        return $relatedValueSkill->fresh();
    }
}
