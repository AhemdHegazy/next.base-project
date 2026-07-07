<?php

namespace App\Domain\Geography\Actions;

use App\Models\District;

class CreateDistrict
{
    public function execute(array $data): District
    {
        return District::create($data);
    }
}
