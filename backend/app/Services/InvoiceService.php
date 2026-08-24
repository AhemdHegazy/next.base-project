<?php

namespace App\Services;

use App\Enums\InvoiceStatus;
use App\Models\Invoice;
use App\Models\InvoiceItem;
use App\Models\Project;
use App\Models\ProjectPayment;
use App\Models\User;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\DB;
use RuntimeException;

/**
 * Business logic for project invoices.
 *
 * Owns the totals math and the status-transition state machine. Items
 * are replaced wholesale on update — simpler than diffing, and the
 * line-item table is small per invoice. Branding fields snapshot from
 * `InvoiceBranding::current()` at create time so historical PDFs stay
 * frozen against future settings changes.
 */
class InvoiceService
{
    public function __construct(
        private readonly InvoiceBrandingService $branding,
    ) {
    }

    /**
     * @param array{
     *   tax_treatment?: string|null,   // 'not_taxable' | 'taxable_no_vat' | 'taxable_with_vat'
     *   from?: string|null,            // YYYY-MM-DD inclusive
     *   to?: string|null,              // YYYY-MM-DD inclusive
     *   status?: string|null,
     * } $filters
     */
    public function list(Project $project, int $perPage = 25, array $filters = []): LengthAwarePaginator
    {
        $query = $project->invoices()
            ->with(['client', 'currency', 'bankAccount.currency', 'items', 'createdBy']);

        $this->applyFilters($query, $filters);

        return $query
            ->orderByDesc('invoice_date')
            ->orderByDesc('created_at')
            ->paginate($perPage);
    }

    /**
     * Accepts either an Eloquent\Builder or a HasMany relation — both
     * support the fluent where/whereDate methods we use here.
     *
     * @param  Builder|HasMany  $query
     */
    private function applyFilters($query, array $filters): void
    {
        $treatment = $filters['tax_treatment'] ?? null;
        if ($treatment === 'not_taxable') {
            $query->where('taxable', false);
        } elseif ($treatment === 'taxable_no_vat') {
            $query->where('taxable', true)->where('vat_applicable', false);
        } elseif ($treatment === 'taxable_with_vat') {
            $query->where('taxable', true)->where('vat_applicable', true);
        }

        if (! empty($filters['from'])) {
            $query->whereDate('invoice_date', '>=', $filters['from']);
        }
        if (! empty($filters['to'])) {
            $query->whereDate('invoice_date', '<=', $filters['to']);
        }

        if (! empty($filters['status'])) {
            $query->where('status', $filters['status']);
        }
    }

    /**
     * @param array{
     *   client_id: string,
     *   currency_id: string,
     *   bank_account_id?: string|null,
     *   invoice_number: string,
     *   subject: string,
     *   invoice_date: string,
     *   vat_applicable?: bool,
     *   vat_percent?: float|string|null,
     *   items: array<int, array{description: string, lump_sum_minor_units: int, billing_percent: float|string}>,
     *   signature_html?: string|null,
     *   footer_html?: string|null,
     *   logo_path?: string|null,
     *   create_draft_payment?: bool,
     * } $data
     */
    public function create(Project $project, array $data, User $createdBy): Invoice
    {
        return DB::transaction(function () use ($project, $data, $createdBy): Invoice {
            $branding = $this->branding->current();

            $taxable = array_key_exists('taxable', $data) ? (bool) $data['taxable'] : true;
            $vatApplicable = (bool) ($data['vat_applicable'] ?? false);
            // VAT only makes sense on a taxable invoice — clear the flag
            // up-front so the cross-state never persists in the row.
            if (! $taxable) {
                $vatApplicable = false;
            }

            $invoice = Invoice::create([
                'project_id' => $project->id,
                'client_id' => $data['client_id'],
                'currency_id' => $data['currency_id'],
                'bank_account_id' => $data['bank_account_id'] ?? null,
                'invoice_number' => $data['invoice_number'],
                'subject' => $data['subject'],
                'invoice_date' => $data['invoice_date'],
                'taxable' => $taxable,
                'vat_applicable' => $vatApplicable,
                'vat_percent' => $data['vat_percent'] ?? 10.00,
                'signature_html_snapshot' => $data['signature_html'] ?? $branding->signature_html,
                'footer_html_snapshot' => $data['footer_html'] ?? $branding->footer_html,
                'logo_path_snapshot' => $data['logo_path'] ?? $branding->logo_path,
                'footer_logo_path_snapshot' => $data['footer_logo_path'] ?? $branding->footer_logo_path,
                'stamp_path_snapshot' => $data['stamp_path'] ?? $branding->stamp_path,
                'status' => InvoiceStatus::Draft,
                'created_by_user_id' => $createdBy->id,
            ]);

            $this->syncItems($invoice, $data['items'] ?? []);
            $this->recomputeTotals($invoice);
            $invoice->refresh();

            if (! empty($data['create_draft_payment'])) {
                ProjectPayment::create([
                    'project_id' => $project->id,
                    'invoice_id' => $invoice->id,
                    'amount_piasters' => (int) $invoice->total_minor_units,
                    'paid_on' => $invoice->invoice_date,
                    'collected' => false,
                    'created_by_user_id' => $createdBy->id,
                ]);
            }

            return $invoice->fresh(['items', 'client', 'currency', 'bankAccount.currency', 'createdBy']);
        });
    }

    /**
     * Patch an invoice. Only Draft invoices may be edited fully; Sent
     * invoices can only have status / payment metadata changed via the
     * dedicated status methods (this method 409s on a Sent invoice).
     */
    public function update(Invoice $invoice, array $data): Invoice
    {
        if ($invoice->status !== InvoiceStatus::Draft) {
            throw new RuntimeException('Only draft invoices can be edited.');
        }

        return DB::transaction(function () use ($invoice, $data): Invoice {
            $invoice->fill(array_intersect_key($data, array_flip([
                'client_id',
                'currency_id',
                'bank_account_id',
                'invoice_number',
                'subject',
                'invoice_date',
                'taxable',
                'vat_applicable',
                'vat_percent',
            ])));

            // Enforce: a non-taxable invoice cannot carry vat_applicable.
            if ($invoice->taxable === false) {
                $invoice->vat_applicable = false;
            }

            if (array_key_exists('signature_html', $data)) {
                $invoice->signature_html_snapshot = $data['signature_html'];
            }
            if (array_key_exists('footer_html', $data)) {
                $invoice->footer_html_snapshot = $data['footer_html'];
            }
            if (array_key_exists('logo_path', $data)) {
                $invoice->logo_path_snapshot = $data['logo_path'];
            }
            if (array_key_exists('footer_logo_path', $data)) {
                $invoice->footer_logo_path_snapshot = $data['footer_logo_path'];
            }
            if (array_key_exists('stamp_path', $data)) {
                $invoice->stamp_path_snapshot = $data['stamp_path'];
            }

            $invoice->save();

            if (array_key_exists('items', $data)) {
                $this->syncItems($invoice, $data['items']);
            }

            $this->recomputeTotals($invoice);

            return $invoice->fresh(['items', 'client', 'currency', 'bankAccount.currency', 'createdBy']);
        });
    }

    /** Replaces all items wholesale. Caller is inside a transaction. */
    private function syncItems(Invoice $invoice, array $items): void
    {
        $invoice->items()->delete();

        foreach (array_values($items) as $i => $row) {
            $lumpSum = (int) ($row['lump_sum_minor_units'] ?? 0);
            $pct = (float) ($row['billing_percent'] ?? 0);
            $amount = (int) round($lumpSum * $pct / 100);

            InvoiceItem::create([
                'invoice_id' => $invoice->id,
                'position' => $i + 1,
                'description' => $row['description'] ?? '',
                'lump_sum_minor_units' => $lumpSum,
                'billing_percent' => $pct,
                'amount_minor_units' => $amount,
            ]);
        }
    }

    public function recomputeTotals(Invoice $invoice): void
    {
        $invoice->loadMissing('items');

        $subtotal = (int) $invoice->items->sum('amount_minor_units');
        // VAT applies only when both flags are true. Not-taxable always
        // yields 0; taxable-without-VAT is also 0 but rendered with a
        // "Not Applicable" label so the reader sees the classification.
        $vat = ($invoice->taxable && $invoice->vat_applicable)
            ? (int) round($subtotal * ((float) $invoice->vat_percent) / 100)
            : 0;
        $total = $subtotal + $vat;

        $invoice->update([
            'subtotal_minor_units' => $subtotal,
            'vat_minor_units' => $vat,
            'total_minor_units' => $total,
        ]);
    }

    public function markSent(Invoice $invoice): Invoice
    {
        $this->assertTransition($invoice, [InvoiceStatus::Draft], InvoiceStatus::Sent);

        $invoice->update([
            'status' => InvoiceStatus::Sent,
            'sent_at' => now(),
        ]);

        return $invoice->fresh();
    }

    public function markPaid(Invoice $invoice): Invoice
    {
        $this->assertTransition($invoice, [InvoiceStatus::Sent, InvoiceStatus::Draft], InvoiceStatus::Paid);

        $invoice->update([
            'status' => InvoiceStatus::Paid,
            'paid_at' => now(),
            'sent_at' => $invoice->sent_at ?? now(),
        ]);

        // Bulk-collect every linked draft payment so marking the invoice
        // Paid also settles the "also create a draft payment" row.
        $invoice->payments()
            ->where('collected', false)
            ->update(['collected' => true]);

        return $invoice->fresh();
    }

    public function markCancelled(Invoice $invoice): Invoice
    {
        $this->assertTransition($invoice, [InvoiceStatus::Draft, InvoiceStatus::Sent], InvoiceStatus::Cancelled);

        $invoice->update(['status' => InvoiceStatus::Cancelled]);

        return $invoice->fresh();
    }

    /**
     * Soft-delete an invoice in any status. Linked payments stay on the
     * project but lose the invoice_id so reports don't join a missing row.
     */
    public function delete(Invoice $invoice): void
    {
        DB::transaction(function () use ($invoice): void {
            $invoice->payments()->update(['invoice_id' => null]);
            $invoice->delete();
        });
    }

    /**
     * @param array<int, InvoiceStatus> $allowedFrom
     */
    private function assertTransition(Invoice $invoice, array $allowedFrom, InvoiceStatus $to): void
    {
        if (! in_array($invoice->status, $allowedFrom, true)) {
            throw new RuntimeException(
                "Cannot transition invoice from {$invoice->status->value} to {$to->value}.",
            );
        }
    }
}
