<?php

namespace App\Domain\Faqs\Actions;

use App\Models\Faq;

class UpdateFaq
{
    public function execute(Faq $faq, array $data): Faq
    {
        $faq->update($data);

        return $faq->fresh();
    }
}
