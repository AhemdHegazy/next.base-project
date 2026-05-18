<?php

namespace App\Domain\Geography\Actions;

use App\Models\School;

class UpdateSchool
{
    public function execute(School $school, array $data): School
    {
        $school->update($data);
        return $school->fresh();
    }
}
