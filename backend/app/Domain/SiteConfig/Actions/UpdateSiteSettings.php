<?php

namespace App\Domain\SiteConfig\Actions;

use App\Domain\SiteConfig\Services\SiteConfigService;
use App\Models\SiteSetting;

class UpdateSiteSettings
{
    public function execute(array $data): SiteSetting
    {
        $settings = SiteSetting::current();

        $settings->update($data);

        SiteConfigService::flush();

        return $settings->fresh();
    }
}
