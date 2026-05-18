<?php

namespace App\Domain\Geography\Actions;

use App\Models\Department;

class CreateDepartment
{
    public function execute(array $data): Department
    {
        return Department::create($data);
    }
}
