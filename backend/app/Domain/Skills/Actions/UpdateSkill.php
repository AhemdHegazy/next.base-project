<?php

namespace App\Domain\Skills\Actions;

use App\Models\Skill;

class UpdateSkill
{
    public function execute(Skill $skill, array $data): Skill
    {
        $skill->update($data);
        return $skill->fresh();
    }
}
