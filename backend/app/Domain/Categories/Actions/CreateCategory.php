<?php

namespace App\Domain\Categories\Actions;

use App\Models\Category;

class CreateCategory
{
    public function execute(array $data): Category
    {
        // Domains are a single global list, so `order` is global too. Linking the
        // new domain to assessments is a separate, explicit step.
        $data['order'] = Category::max('order') + 1;

        return Category::create($data);
    }
}
