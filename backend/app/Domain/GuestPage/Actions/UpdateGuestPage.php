<?php

namespace App\Domain\GuestPage\Actions;

use App\Models\GuestPage;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

class UpdateGuestPage
{
    public function execute(
        GuestPage $page,
        array $data,
        ?UploadedFile $image = null,
        bool $removeImage = false,
    ): GuestPage {
        if ($image) {
            $previous = $page->image_path;
            $data['image_path'] = $image->store(GuestPage::IMAGE_DIR, GuestPage::IMAGE_DISK);
            if (filled($previous)) {
                Storage::disk(GuestPage::IMAGE_DISK)->delete($previous);
            }
        } elseif ($removeImage) {
            $previous = $page->image_path;
            $data['image_path'] = null;
            if (filled($previous)) {
                Storage::disk(GuestPage::IMAGE_DISK)->delete($previous);
            }
        }

        $page->update($data);

        return $page->fresh();
    }
}
