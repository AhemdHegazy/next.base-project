<?php

namespace App\Domain\Geography\Actions;

use App\Models\School;

class CreateSchool
{
    public function execute(array $data): School
    {
        return School::create($data);
    }
}
