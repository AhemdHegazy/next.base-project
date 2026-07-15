<?php

namespace App\Domain\Reports\Actions;

use App\Models\ReportLink;
use App\Models\User;
use App\Notifications\ReportLinkNotification;
use Illuminate\Support\Facades\Notification;

class EmailManagersOfReportLink
{
    public function execute(ReportLink $reportLink): int
    {
        $managers = User::where('role', 'manager')->where('is_active', true)->get();

        Notification::send($managers, new ReportLinkNotification($reportLink, ['mail']));

        return $managers->count();
    }
}
