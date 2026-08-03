<?php

namespace App\Domain\Faqs\Actions;

use App\Models\Faq;

class DeleteFaq
{
    public function execute(Faq $faq): void
    {
        $faq->delete();
    }
}
