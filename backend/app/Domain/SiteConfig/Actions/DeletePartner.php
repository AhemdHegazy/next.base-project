<?php

namespace App\Domain\SiteConfig\Actions;

use App\Domain\SiteConfig\Services\SiteConfigService;
use App\Models\Partner;
use Illuminate\Support\Facades\Storage;

class DeletePartner
{
    public function execute(Partner $partner): void
    {
        $logo = $partner->logo_path;

        $partner->delete();

        if (filled($logo) && ! str_starts_with($logo, '/')) {
            Storage::disk(Partner::LOGO_DISK)->delete($logo);
        }

        SiteConfigService::flush();
    }
}
