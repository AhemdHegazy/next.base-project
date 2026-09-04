<?php

namespace App\Services;

use App\Models\InvoiceBranding;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/**
 * Read + write API for the singleton `invoice_brandings` row.
 *
 * Mirrors `WorkRuleService`: lazy-creates the row, caches it 60 s,
 * flushes the cache on every write. Logo uploads land in the public
 * disk under `invoice-branding/`.
 */
class InvoiceBrandingService
{
    private const CACHE_TTL = 60;

    private const CACHE_KEY = 'invoice_branding:current';

    /**
     * Default signature used when the row is created on first read.
     *
     * Built from `config('brand.*')` rather than a class constant so the
     * identity lives in exactly one place — see `config/brand.php`.
     */
    private function defaultSignature(): string
    {
        $company = config('brand.company');

        return "For {$company}\n".config('brand.signatory')."\n{$company}";
    }

    /** Default footer used when the row is created on first read. */
    private function defaultFooter(): string
    {
        return 'Mail: '.config('brand.mail')."\n"
            .'Website: '.config('brand.website')."\n"
            .'Tel/Fax: '.config('brand.phone')."\n"
            .'Address: '.config('brand.address');
    }

    public function current(): InvoiceBranding
    {
        return Cache::remember(self::CACHE_KEY, self::CACHE_TTL, function (): InvoiceBranding {
            return InvoiceBranding::query()->first() ?? InvoiceBranding::create([
                'signature_html' => $this->defaultSignature(),
                'footer_html' => $this->defaultFooter(),
            ]);
        });
    }

    /**
     * @param array{ signature_html?: string|null, footer_html?: string|null } $data
     */
    public function update(array $data, User $admin): InvoiceBranding
    {
        return DB::transaction(function () use ($data, $admin): InvoiceBranding {
            $row = $this->current();
            $row->update([
                ...$data,
                'updated_by' => $admin->id,
            ]);

            $this->flush();

            return $row->fresh();
        });
    }

    public function uploadLogo(UploadedFile $file, User $admin): InvoiceBranding
    {
        return DB::transaction(function () use ($file, $admin): InvoiceBranding {
            $row = $this->current();

            // Replace any existing logo, never accumulate orphans.
            if ($row->logo_path && Storage::disk('public')->exists($row->logo_path)) {
                Storage::disk('public')->delete($row->logo_path);
            }

            $path = $file->store('invoice-branding', 'public');

            $row->update([
                'logo_path' => $path,
                'updated_by' => $admin->id,
            ]);

            $this->flush();

            return $row->fresh();
        });
    }

    public function uploadFooterLogo(UploadedFile $file, User $admin): InvoiceBranding
    {
        return DB::transaction(function () use ($file, $admin): InvoiceBranding {
            $row = $this->current();

            if ($row->footer_logo_path && Storage::disk('public')->exists($row->footer_logo_path)) {
                Storage::disk('public')->delete($row->footer_logo_path);
            }

            $path = $file->store('invoice-branding', 'public');

            $row->update([
                'footer_logo_path' => $path,
                'updated_by' => $admin->id,
            ]);

            $this->flush();

            return $row->fresh();
        });
    }

    public function deleteFooterLogo(User $admin): InvoiceBranding
    {
        return DB::transaction(function () use ($admin): InvoiceBranding {
            $row = $this->current();

            if ($row->footer_logo_path && Storage::disk('public')->exists($row->footer_logo_path)) {
                Storage::disk('public')->delete($row->footer_logo_path);
            }

            $row->update([
                'footer_logo_path' => null,
                'updated_by' => $admin->id,
            ]);

            $this->flush();

            return $row->fresh();
        });
    }

    public function deleteLogo(User $admin): InvoiceBranding
    {
        return DB::transaction(function () use ($admin): InvoiceBranding {
            $row = $this->current();

            if ($row->logo_path && Storage::disk('public')->exists($row->logo_path)) {
                Storage::disk('public')->delete($row->logo_path);
            }

            $row->update([
                'logo_path' => null,
                'updated_by' => $admin->id,
            ]);

            $this->flush();

            return $row->fresh();
        });
    }

    public function uploadStamp(UploadedFile $file, User $admin): InvoiceBranding
    {
        return DB::transaction(function () use ($file, $admin): InvoiceBranding {
            $row = $this->current();

            if ($row->stamp_path && Storage::disk('public')->exists($row->stamp_path)) {
                Storage::disk('public')->delete($row->stamp_path);
            }

            $path = $file->store('invoice-branding', 'public');

            $row->update([
                'stamp_path' => $path,
                'updated_by' => $admin->id,
            ]);

            $this->flush();

            return $row->fresh();
        });
    }

    public function deleteStamp(User $admin): InvoiceBranding
    {
        return DB::transaction(function () use ($admin): InvoiceBranding {
            $row = $this->current();

            if ($row->stamp_path && Storage::disk('public')->exists($row->stamp_path)) {
                Storage::disk('public')->delete($row->stamp_path);
            }

            $row->update([
                'stamp_path' => null,
                'updated_by' => $admin->id,
            ]);

            $this->flush();

            return $row->fresh();
        });
    }

    public function flush(): void
    {
        Cache::forget(self::CACHE_KEY);
    }
}
