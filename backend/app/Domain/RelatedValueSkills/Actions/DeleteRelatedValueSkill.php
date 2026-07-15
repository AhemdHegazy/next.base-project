<?php

namespace App\Domain\RelatedValueSkills\Actions;

use App\Models\RelatedValueSkill;

class DeleteRelatedValueSkill
{
    public function execute(RelatedValueSkill $relatedValueSkill): void
    {
        $relatedValueSkill->delete();
    }
}
