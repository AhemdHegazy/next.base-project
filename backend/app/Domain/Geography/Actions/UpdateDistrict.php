<?php

namespace App\Domain\Geography\Actions;

use App\Models\District;

class UpdateDistrict
{
    public function execute(District $district, array $data): District
    {
        $district->update($data);
        return $district->fresh();
    }
}
