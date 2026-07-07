<?php

namespace App\Domain\Assigns\Actions;

use App\Models\Assign;

class CreateAssign
{
    public function execute(array $data): Assign
    {
        $exists = Assign::where('assessment_id', $data['assessment_id'])
            ->where('assignable_type', $data['assignable_type'])
            ->where('assignable_id', $data['assignable_id'])
            ->where('is_active', true)
            ->exists();

        abort_if($exists, 422, 'This assessment is already actively assigned to this target.');

        return Assign::create($data);
    }
}
