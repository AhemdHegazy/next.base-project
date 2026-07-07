<?php

namespace App\Domain\Skills\Actions;

use App\Models\Skill;

class DeleteSkill
{
    public function execute(Skill $skill): void
    {
        $skill->delete();
    }
}
