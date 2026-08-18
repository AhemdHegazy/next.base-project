<?php

namespace App\Domain\SiteConfig\Actions;

use App\Domain\SiteConfig\Services\SiteConfigService;
use App\Models\Partner;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

class UpdatePartner
{
    public function execute(Partner $partner, array $data, ?UploadedFile $logo = null): Partner
    {
        if ($logo) {
            $previous = $partner->logo_path;
            $data['logo_path'] = $logo->store(Partner::LOGO_DIR, Partner::LOGO_DISK);

            // Seeded partners point at static "/branding" assets that are shipped
            // with the frontend — only uploads are ours to delete.
            if (filled($previous) && ! str_starts_with($previous, '/')) {
                Storage::disk(Partner::LOGO_DISK)->delete($previous);
            }
        }

        $partner->update($data);

        SiteConfigService::flush();

        return $partner->fresh();
    }
}
