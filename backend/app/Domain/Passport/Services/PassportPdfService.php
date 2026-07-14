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
     * Generate the passport PDF for the given record.
     * Returns the storage-relative path, or null on failure.
     */
    public function generate(PassportRecord $record): ?string
    {
        try {
            $record->loadMissing(['student.school.area', 'student.area', 'category']);

            $design = null;
            if ($record->category_id && $record->stepSubmission) {
                $journey = Journey::where('is_active', true)->first();
                if ($journey) {
                    $design = PassportDesign::where('journey_id', $journey->id)
                        ->where('category_id', $record->category_id)
                        ->first();
                }
            }

            $fields = $record->fields_json ?? [];

            $pdf = $this->makePdf();

            $html = view('passport.certificate', [
                'record'      => $record,
                'design'      => $design,
                'fields'      => $fields,
                'coverColor'  => $design?->cover_color ?: '#1F6B4C',
                'coverImage'  => $design?->cover_image_path
                    ? Storage::disk('public')->path($design->cover_image_path)
                    : null,
                'badgeImage'  => $design?->badge_image_path
                    ? Storage::disk('public')->path($design->badge_image_path)
                    : null,
            ])->render();

            $pdf->WriteHTML($html);

            $relative = "passports/pdf/{$record->uuid}.pdf";
            Storage::disk('public')->makeDirectory('passports/pdf');
            Storage::disk('public')->put($relative, $pdf->Output($record->uuid . '.pdf', 'S'));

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
     * Resolve and assign the badge image path (from PassportDesign) to the record.
     * Badge is a static per-category image — no PDF rendering involved.
     */
    public function resolveBadge(PassportRecord $record): ?string
    {
        if (!$record->category_id) {
            return null;
        }

        $journey = Journey::where('is_active', true)->first();
        if (!$journey) {
            return null;
        }

        $design = PassportDesign::where('journey_id', $journey->id)
            ->where('category_id', $record->category_id)
            ->first();

        if ($design?->badge_image_path) {
            $record->update(['badge_path' => $design->badge_image_path]);
            return $design->badge_image_path;
        }

        return null;
    }

    private function makePdf(): Mpdf
    {
        $defaultConfig = (new ConfigVariables())->getDefaults();
        $fontDirs = $defaultConfig['fontDir'];

        $defaultFontConfig = (new FontVariables())->getDefaults();
        $fontData = $defaultFontConfig['fontdata'];

        // Optional Tajawal font (TTFs placed in storage/fonts/)
        $customFontPath = storage_path('fonts');
        if (is_file($customFontPath . '/Tajawal-Regular.ttf')) {
            $fontDirs[] = $customFontPath;
            $fontData['tajawal'] = [
                'R' => 'Tajawal-Regular.ttf',
                'B' => 'Tajawal-Bold.ttf',
            ];
            $defaultFont = 'tajawal';
        } else {
            $defaultFont = 'dejavusans';
        }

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