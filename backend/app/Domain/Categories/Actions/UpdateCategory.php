<?php

namespace App\Domain\Categories\Actions;

use App\Models\Category;

class UpdateCategory
{
    public function execute(Category $category, array $data): Category
    {
        $category->update($data);
        return $category->fresh();
    }
}
