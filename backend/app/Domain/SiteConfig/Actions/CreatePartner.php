<?php

namespace App\Domain\SiteConfig\Actions;

use App\Domain\SiteConfig\Services\SiteConfigService;
use App\Models\Partner;
use Illuminate\Http\UploadedFile;

class CreatePartner
{
    public function execute(array $data, ?UploadedFile $logo = null): Partner
    {
        if ($logo) {
            $data['logo_path'] = $logo->store(Partner::LOGO_DIR, Partner::LOGO_DISK);
        }

        // New partners land at the end of the carousel unless a position was set.
        $data['order'] ??= (int) Partner::max('order') + 1;

        $partner = Partner::create($data);

        SiteConfigService::flush();

        return $partner;
    }
}
