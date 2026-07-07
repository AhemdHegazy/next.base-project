<?php

namespace App\Domain\Skills\Actions;

use App\Models\Skill;

class CreateSkill
{
    public function execute(array $data): Skill
    {
        return Skill::create($data);
    }
}
