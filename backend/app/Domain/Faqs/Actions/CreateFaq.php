<?php

namespace App\Domain\Faqs\Actions;

use App\Models\Faq;

class CreateFaq
{
    public function execute(array $data): Faq
    {
        // New entries land at the end of the accordion unless the admin pinned a position.
        $data['order'] ??= (int) Faq::max('order') + 1;

        return Faq::create($data);
    }
}
