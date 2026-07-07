<?php

namespace App\Domain\Categories\Actions;

use App\Models\Category;

class CreateCategory
{
    public function execute(array $data): Category
    {
        $data['order'] = Category::where('assessment_id', $data['assessment_id'])->max('order') + 1;
        return Category::create($data);
    }
}
