<?php

namespace App\Services;

use App\Enums\InvoiceStatus;
use App\Models\Invoice;
use App\Models\Project;
use App\Models\ProjectPayment;
use App\Models\User;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;

/**
 * Business logic for project payments.
 *
 * Handles recording payments, listing, deletion, and the finance
 * summary math. Money is always in integer piasters — never float,
 * never decimal. Payments may optionally be linked to an Invoice; when
 * a linked payment is collected the invoice is automatically marked
 * Paid, and vice-versa.
 */
class ProjectPaymentService
{
    public function __construct(
        private readonly InvoiceService $invoices,
    ) {
    }

    public function list(Project $project, int $perPage = 25): LengthAwarePaginator
    {
        return $project->payments()
            ->with(['createdBy', 'attachment', 'invoice.currency'])
            ->orderBy('paid_on', 'desc')
            ->orderBy('created_at', 'desc')
            ->paginate($perPage);
    }

    public function record(Project $project, array $data, User $createdBy): ProjectPayment
    {
        return DB::transaction(function () use ($project, $data, $createdBy) {
            $invoiceId = $data['invoice_id'] ?? null;
            $invoice = $invoiceId ? Invoice::find($invoiceId) : null;

            $collected = array_key_exists('collected', $data) ? (bool) $data['collected'] : true;

            // If the linked invoice is already paid, force collected = true.
            if ($invoice && $invoice->status === InvoiceStatus::Paid) {
                $collected = true;
            }

            $payment = ProjectPayment::create([
                'project_id' => $project->id,
                'invoice_id' => $invoiceId,
                'amount_piasters' => $data['amount_piasters'],
                'paid_on' => $data['paid_on'],
                'collected' => $collected,
                'note' => $data['note'] ?? null,
                'created_by_user_id' => $createdBy->id,
            ]);

            // Collecting a payment that is linked to a payable invoice marks the invoice paid.
            if ($collected && $invoice && in_array($invoice->status, [InvoiceStatus::Draft, InvoiceStatus::Sent])) {
                $this->invoices->markPaid($invoice);
            }

            return $payment;
        });
    }

    /**
     * Patch a payment in place. Only the keys present in `$data` are
     * applied. When `collected` flips to true on a linked invoice, the
     * invoice is automatically marked paid.
     */
    public function update(ProjectPayment $payment, array $data): ProjectPayment
    {
        return DB::transaction(function () use ($payment, $data) {
            $allowed = array_intersect_key($data, array_flip([
                'amount_piasters', 'paid_on', 'collected', 'note', 'invoice_id',
            ]));

            if (! empty($allowed)) {
                $payment->fill($allowed)->save();
            }

            $payment->refresh();

            // If the payment is now collected and linked to a payable invoice, mark it paid.
            if ($payment->collected && $payment->invoice_id) {
                $invoice = Invoice::find($payment->invoice_id);
                if ($invoice && in_array($invoice->status, [InvoiceStatus::Draft, InvoiceStatus::Sent])) {
                    $this->invoices->markPaid($invoice);
                }
            }

            return $payment->refresh();
        });
    }

    /** Mark a draft-invoice payment as collected. Idempotent. */
    public function markCollected(ProjectPayment $payment): ProjectPayment
    {
        return DB::transaction(function () use ($payment) {
            if (! $payment->collected) {
                $payment->collected = true;
                $payment->save();
            }

            // Sync the linked invoice if it is still in a payable state.
            if ($payment->invoice_id) {
                $invoice = Invoice::find($payment->invoice_id);
                if ($invoice && in_array($invoice->status, [InvoiceStatus::Draft, InvoiceStatus::Sent])) {
                    $this->invoices->markPaid($invoice);
                }
            }

            return $payment->refresh();
        });
    }

    public function delete(ProjectPayment $payment): void
    {
        $payment->delete();
    }

    public function summarize(Project $project): array
    {
        // `total_paid` only counts collected payments — draft invoices
        // sit in `total_drafted` until they're marked collected. Progress
        // and remaining track the collected total so the bar doesn't
        // jump on uncollected drafts.
        $totalPaid = (int) $project->payments()->where('collected', true)->sum('amount_piasters');
        $totalDrafted = (int) $project->payments()->where('collected', false)->sum('amount_piasters');
        $contractPrice = $project->contract_price_piasters ?? 0;
        $remaining = max(0, $contractPrice - $totalPaid);
        $percentPaid = $contractPrice > 0
            ? min(100, round(($totalPaid / $contractPrice) * 100, 2))
            : ($totalPaid > 0 ? 100.0 : 0.0);

        return [
            'contract_price_piasters' => $contractPrice,
            'total_paid_piasters' => $totalPaid,
            'total_drafted_piasters' => $totalDrafted,
            'remaining_piasters' => $remaining,
            'percent_paid' => $percentPaid,
            'payment_count' => $project->payments()->count(),
            'collected_count' => $project->payments()->where('collected', true)->count(),
            'draft_count' => $project->payments()->where('collected', false)->count(),
            'attachment_count' => $project->attachments()->count(),
        ];
    }
}
