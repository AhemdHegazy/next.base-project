<?php

namespace App\Http\Resources;

use App\Models\Partner;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Storage;

class PartnerResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'        => $this->id,
            'name_ar'   => $this->name_ar,
            'name_en'   => $this->name_en,
            'logo_path' => $this->logo_path,
            'logo_url'  => self::logoUrl($this->logo_path),
            'url'       => $this->url,
            'order'     => $this->order,
            'is_active' => $this->is_active,
        ];
    }

    /**
     * Seeded partners point at static frontend assets ("/branding/…") which are
     * already web-reachable; uploaded ones live on the public disk.
     */
    public static function logoUrl(?string $path): ?string
    {
        if (blank($path)) {
            return null;
        }

        return str_starts_with($path, '/') || str_starts_with($path, 'http')
            ? $path
            : Storage::disk(Partner::LOGO_DISK)->url($path);
    }
}
