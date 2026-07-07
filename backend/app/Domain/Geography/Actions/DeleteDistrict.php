<?php

namespace App\Domain\Geography\Actions;

use App\Models\District;

class DeleteDistrict
{
    public function execute(District $district): void
    {
        $district->delete();
    }
}
