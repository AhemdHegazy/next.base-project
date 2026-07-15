<?php

namespace App\Domain\Reports\Actions;

use App\Models\ReportLink;

class CreateReportLink
{
    public function execute(array $data): ReportLink
    {
        return ReportLink::create($data);
    }
}
