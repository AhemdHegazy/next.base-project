<?php

namespace App\Http\Resources;

use App\Models\GuestPage;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Storage;

class GuestPageResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'title_ar'       => $this->title_ar,
            'description_ar' => $this->description_ar,
            'image_url'      => self::imageUrl($this->image_path),
        ];
    }

    public static function imageUrl(?string $path): ?string
    {
        if (blank($path)) {
            return null;
        }

        return Storage::disk(GuestPage::IMAGE_DISK)->url($path);
    }
}
