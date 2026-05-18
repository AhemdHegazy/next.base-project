<?php

namespace App\Domain\Geography\Actions;

use App\Models\Department;

class DeleteDepartment
{
    public function execute(Department $department): void
    {
        abort_if(
            $department->schools()->exists(),
            422,
            'Cannot delete department with existing schools.'
        );

        $department->delete();
    }
}
