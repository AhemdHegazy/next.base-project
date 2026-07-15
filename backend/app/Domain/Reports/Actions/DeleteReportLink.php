<?php

namespace App\Domain\Reports\Actions;

use App\Models\ReportLink;

class DeleteReportLink
{
    public function execute(ReportLink $reportLink): void
    {
        $reportLink->delete();
    }
}
