<?php

namespace App\Domain\Passport\Services;

use App\Models\Journey;
use App\Models\PassportDesign;
use App\Models\PassportRecord;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Mpdf\Config\ConfigVariables;
use Mpdf\Config\FontVariables;
use Mpdf\Mpdf;

class PassportPdfService
{
    /**
     * Generate the passport PDF for the given record and persist it.
     * Returns the storage-relative path, or null on failure.
     */
    public function generate(PassportRecord $record): ?string
    {
        try {
            $record->loadMissing(['student.school.area', 'student.area', 'category']);

            // Resolve the design by (active journey, category) — the same lookup the
            // admin preview uses. It must NOT be gated on the passport step submission:
            // a record whose step_submission_id is null (e.g. a journey with no
            // passport-type step) still has a category and therefore a design, and
            // gating here rendered those passports with no cover/inner image at all.
            $design = null;
            if ($record->category_id) {
                $journey = Journey::where('is_active', true)->first();
                if ($journey) {
                    $design = PassportDesign::where('journey_id', $journey->id)
                        ->where('category_id', $record->category_id)
                        ->first();
                }
            }

            $bytes = $this->renderBytes($record, $design);

            $relative = "passports/pdf/{$record->uuid}.pdf";
            Storage::disk('public')->makeDirectory('passports/pdf');
            Storage::disk('public')->put($relative, $bytes);

            $record->update(['pdf_path' => $relative]);

            return $relative;
        } catch (\Throwable $e) {
            Log::error('Passport PDF generation failed', [
                'record_id' => $record->id,
                'error'     => $e->getMessage(),
                'trace'     => $e->getTraceAsString(),
            ]);

            return null;
        }
    }

    /**
     * Render the passport PDF for a record + design and return the raw bytes
     * (no persistence). Used by the admin sample-preview endpoint so what the
     * admin approves is exactly what students receive.
     */
    public function render(PassportRecord $record, ?PassportDesign $design): string
    {
        return $this->renderBytes($record, $design);
    }

    /**
     * Shared render path: build the blade with the design's images + field
     * positions and return the mPDF output as a string. Both generate() (which
     * then persists) and render() (which returns the bytes) go through here.
     */
    private function renderBytes(PassportRecord $record, ?PassportDesign $design): string
    {
        $fields = $record->fields_json ?? [];

        $pdf = $this->makePdf();

        $html = view('passport.certificate', [
            'record'         => $record,
            'design'         => $design,
            'fields'         => $fields,
            'coverColor'     => $design?->cover_color ?: '#1F6B4C',
            'coverImage'     => $this->localImagePath($design?->cover_image_path),
            'innerImage'     => $this->localImagePath($design?->inner_image_path),
            'badgeImage'     => $this->localImagePath($design?->badge_image_path),
            'fieldPositions' => $design?->field_positions ?? [],
        ])->render();

        $pdf->WriteHTML($html);

        return $pdf->Output($record->uuid . '.pdf', 'S');
    }

    /**
     * Absolute on-disk path for a stored image, with forward slashes so the
     * blade's `file://` URLs resolve on every platform (Windows included).
     */
    private function localImagePath(?string $storagePath): ?string
    {
        if (!$storagePath) {
            return null;
        }

        return str_replace('\\', '/', Storage::disk('public')->path($storagePath));
    }

    /**
     * Resolve and assign the badge image path (from PassportDesign) to the record.
     * Badge is a static per-category image — no PDF rendering involved.
     *
     * Prefer the passport's own category design; if that row has no badge image
     * yet (admin hasn't uploaded one), fall back to any other design on the
     * same journey that does — otherwise has_badge students get a chip with
     * nothing to show or download.
     */
    public function resolveBadge(PassportRecord $record): ?string
    {
        $journey = Journey::where('is_active', true)->first();
        if (! $journey) {
            return null;
        }

        $path = null;

        if ($record->category_id) {
            $path = PassportDesign::where('journey_id', $journey->id)
                ->where('category_id', $record->category_id)
                ->value('badge_image_path');
        }

        if (! $path) {
            $path = PassportDesign::where('journey_id', $journey->id)
                ->whereNotNull('badge_image_path')
                ->orderBy('id')
                ->value('badge_image_path');
        }

        if (! $path) {
            return null;
        }

        if ($record->badge_path !== $path) {
            $record->update(['badge_path' => $path]);
        }

        return $path;
    }

    private function makePdf(): Mpdf
    {
        $defaultConfig = (new ConfigVariables())->getDefaults();
        $fontDirs = $defaultConfig['fontDir'];

        $defaultFontConfig = (new FontVariables())->getDefaults();
        $fontData = $defaultFontConfig['fontdata'];

        // Arabic passport fonts (TTFs placed in storage/fonts/). Each design field
        // may pick amiri | tajawal | cairo; all three must be registered so the
        // blade's per-field font-family resolves. Same faces are self-hosted as
        // web fonts (public/fonts/arabic) so the React preview matches the PDF.
        $customFontPath = storage_path('fonts');
        $fontDirs[] = $customFontPath;
        foreach ([
            'amiri'   => ['R' => 'Amiri-Regular.ttf',   'B' => 'Amiri-Bold.ttf'],
            'tajawal' => ['R' => 'Tajawal-Regular.ttf', 'B' => 'Tajawal-Bold.ttf'],
            'cairo'   => ['R' => 'Cairo-Regular.ttf',   'B' => 'Cairo-Bold.ttf'],
        ] as $name => $files) {
            if (is_file($customFontPath . '/' . $files['R'])) {
                $fontData[$name] = $files;
            } else {
                // TODO: drop the missing TTF here to enable this face; never fall
                // back to a Latin font for Arabic text.
                Log::warning("Passport font missing: storage/fonts/{$files['R']} — '{$name}' will be unavailable.");
            }
        }

        $defaultFont = isset($fontData['amiri'])
            ? 'amiri'
            : (isset($fontData['tajawal']) ? 'tajawal' : 'dejavusans');

        $mpdf = new Mpdf([
            'mode'              => 'utf-8',
            'format'            => 'A4-L',
            'margin_top'        => 0,
            'margin_bottom'     => 0,
            'margin_left'       => 0,
            'margin_right'      => 0,
            'default_font'      => $defaultFont,
            'fontDir'           => $fontDirs,
            'fontdata'          => $fontData,
            'autoScriptToLang'  => true,
            'autoLangToFont'    => true,
        ]);

        $mpdf->SetDirectionality('rtl');
        $mpdf->SetDisplayMode('fullpage');

        return $mpdf;
    }
}
