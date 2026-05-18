<?php

namespace App\Domain\Geography\Actions;

use App\Models\Department;

class UpdateDepartment
{
    public function execute(Department $department, array $data): Department
    {
        $department->update($data);
        return $department->fresh();
    }
}
