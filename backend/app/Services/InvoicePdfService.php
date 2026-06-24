<?php

namespace App\Services;

use App\Models\Invoice;
use Illuminate\Filesystem\FilesystemAdapter;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\View;
use Mpdf\Mpdf;
use Mpdf\Output\Destination;

/**
 * Renders an invoice to a PDF binary string using mPDF — same engine
 * already used for monthly timesheet exports. mPDF is preferred over
 * DomPDF for RTL / Arabic glyph support.
 *
 * Snapshots from the invoice itself drive the output; we never touch
 * `InvoiceBranding::current()` here so old PDFs reproduce exactly.
 */
class InvoicePdfService
{
    public function __construct(
        private readonly InvoiceBrandingService $branding,
    ) {
    }

    public function render(Invoice $invoice): string
    {
        $disk = Storage::disk('public');
        $logoAbsolutePath = null;

        if ($invoice->logo_path_snapshot && $disk->exists($invoice->logo_path_snapshot)) {
            $logoAbsolutePath = $disk->path($invoice->logo_path_snapshot);
        }

        if (! $logoAbsolutePath) {
            $currentPath = $this->branding->current()->logo_path;
            if ($currentPath && $disk->exists($currentPath)) {
                $logoAbsolutePath = $disk->path($currentPath);
            }
        }

        $stampAbsolutePath = null;
        if ($invoice->stamp_path_snapshot && $disk->exists($invoice->stamp_path_snapshot)) {
            $stampAbsolutePath = $disk->path($invoice->stamp_path_snapshot);
        }
        if (! $stampAbsolutePath) {
            $currentStamp = $this->branding->current()->stamp_path;
            if ($currentStamp && $disk->exists($currentStamp)) {
                $stampAbsolutePath = $disk->path($currentStamp);
            }
        }

        // Last-resort fallback: a stamp dropped directly in public/.
        if (! $stampAbsolutePath) {
            foreach (['stamp.jpeg', 'stamp.jpg', 'stamp.png'] as $candidate) {
                $candidate = public_path($candidate);
                if (file_exists($candidate)) {
                    $stampAbsolutePath = $candidate;
                    break;
                }
            }
        }

        $html = View::make('exports.invoice', [
            'invoice' => $invoice,
            'currency' => $invoice->currency,
            'client' => $invoice->client,
            'project' => $invoice->project,
            'bankAccount' => $invoice->bankAccount,
            'items' => $invoice->items,
            'logoAbsolutePath' => $logoAbsolutePath,
            'stampAbsolutePath' => $stampAbsolutePath,
        ])->render();

        $tempDir = storage_path('app/mpdf');
        if (! is_dir($tempDir)) {
            mkdir($tempDir, 0775, true);
        }

        // margin_left/right are used in buildFooterHtml for negative-margin
        // bleed; keep all three in sync or the footer won't span full width.
        $marginH = 15;
        $bottomMargin = 34;

        $font = $this->resolveFont();

        $mpdfConfig = [
            'mode' => 'utf-8',
            'format' => 'A4',
            'orientation' => 'P',
            'margin_left' => $marginH,
            'margin_right' => $marginH,
            'margin_top' => 14,
            'margin_bottom' => $bottomMargin,
            'margin_footer' => 0,
            'autoScriptToLang' => true,
            'autoLangToFont' => true,
            'default_font' => $font['default_font'],
            'tempDir' => $tempDir,
        ];

        // Only override font paths when a custom font was resolved; passing
        // empty arrays wipes mPDF's built-in registry and crashes SetFont.
        if (!empty($font['fontDir'])) {
            $mpdfConfig['fontDir'] = $font['fontDir'];
        }
        if (!empty($font['fontdata'])) {
            $mpdfConfig['fontdata'] = $font['fontdata'];
        }

        $mpdf = new Mpdf($mpdfConfig);

        $mpdf->SetTitle("Invoice {$invoice->invoice_number}");
        $mpdf->SetHTMLFooter($this->buildFooterHtml($invoice, $disk, $marginH));
        $mpdf->WriteHTML($html);

        return $mpdf->Output("INV-{$invoice->invoice_number}.pdf", Destination::STRING_RETURN);
    }

    /**
     * Build the navy footer band as a standalone HTML fragment. Passed
     * to mPDF's SetHTMLFooter so the engine renders it inside the
     * reserved bottom margin on every page without affecting the body
     * flow (the previous in-body / fixed-position approaches caused
     * mPDF to balloon the page count).
     *
     * If the invoice carries a snapshotted `footer_logo_path` we render
     * the uploaded image; otherwise we fall back to the "R" letterform
     * placeholder so legacy invoices look identical.
     */
    /**
     * Detect Cambria on the host. Checks a project-local copy first so
     * the font works on any OS; falls back to Windows system fonts on dev
     * machines. Returns dejavusans config when Cambria is unavailable.
     */
    private function resolveFont(): array
    {
        $sep = DIRECTORY_SEPARATOR;
        foreach ([base_path('resources/fonts'), 'C:\\Windows\\Fonts'] as $dir) {
            if (is_dir($dir) && file_exists("{$dir}{$sep}cambria.ttf")) {
                return [
                    'fontDir'      => [$dir],
                    'fontdata'     => ['cambria' => [
                        'R'  => 'cambria.ttf',
                        'B'  => file_exists("{$dir}{$sep}cambriab.ttf") ? 'cambriab.ttf' : 'cambria.ttf',
                        'I'  => file_exists("{$dir}{$sep}cambriai.ttf") ? 'cambriai.ttf' : 'cambria.ttf',
                        'BI' => file_exists("{$dir}{$sep}cambriaz.ttf") ? 'cambriaz.ttf' : 'cambria.ttf',
                    ]],
                    'default_font' => 'cambria',
                ];
            }
        }

        return ['fontDir' => [], 'fontdata' => [], 'default_font' => 'dejavusans'];
    }

    private function buildFooterHtml(Invoice $invoice, FilesystemAdapter $disk, int $marginH = 14): string
    {
        $contact = e($invoice->footer_html_snapshot ?? '');
        $contact = nl2br($contact, false);

        $mark = '<span style="display:inline-block; width:12mm; height:12mm; background-color:#ffffff; color:#1e3a5f; text-align:center; line-height:12mm; font-weight:700; font-size:14px;">R</span>';

        $footerLogoPath = $invoice->footer_logo_path_snapshot;
        if (! $footerLogoPath) {
            $footerLogoPath = $this->branding->current()->footer_logo_path;
        }

        if ($footerLogoPath && $disk->exists($footerLogoPath)) {
            $absolute = $disk->path($footerLogoPath);
            $mark = '<img src="' . e($absolute) . '" style="height:12mm; max-width:32mm;" alt="">';
        }

        // Negative left margin + explicit A4 width (210mm) bleeds the band
        // to the full page width, overriding the page's left/right margins.
        $bleed = "{$marginH}mm";
        return <<<HTML
<table style="width:210mm; margin-left:-{$bleed}; margin-right:-{$bleed}; border-collapse:collapse; background-color:#34465c; color:#f1f5f9; font-size:9.5px; line-height:1.4;">
    <tr>
        <td style="padding:6mm 8mm; vertical-align:middle;">{$contact}</td>
        <td style="padding:6mm 8mm; vertical-align:middle; text-align:right; width:36mm;">{$mark}</td>
    </tr>
</table>
HTML;
    }
}
