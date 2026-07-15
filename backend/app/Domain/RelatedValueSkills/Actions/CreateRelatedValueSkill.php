<?php

namespace App\Domain\RelatedValueSkills\Actions;

use App\Models\RelatedValueSkill;

class CreateRelatedValueSkill
{
    public function execute(array $data): RelatedValueSkill
    {
        return RelatedValueSkill::create($data);
    }
}
