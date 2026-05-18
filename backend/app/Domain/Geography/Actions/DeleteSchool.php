<?php

namespace App\Domain\Geography\Actions;

use App\Models\School;

class DeleteSchool
{
    public function execute(School $school): void
    {
        $school->delete();
    }
}
