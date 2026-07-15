<?php

namespace App\Domain\Reports\Actions;

use App\Models\ReportLink;

class UpdateReportLink
{
    public function execute(ReportLink $reportLink, array $data): ReportLink
    {
        $reportLink->update($data);

        return $reportLink->fresh();
    }
}
