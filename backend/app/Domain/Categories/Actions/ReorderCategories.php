<?php

namespace App\Domain\Categories\Actions;

use App\Models\Category;

class ReorderCategories
{
    public function execute(array $items): void
    {
        foreach ($items as $item) {
            Category::where('id', $item['id'])->update(['order' => $item['order']]);
        }
    }
}
