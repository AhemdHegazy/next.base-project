<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Invoice\SendInvoiceEmailRequest;
use App\Http\Requests\Invoice\StoreInvoiceRequest;
use App\Http\Requests\Invoice\UpdateInvoiceRequest;
use App\Http\Resources\InvoiceResource;
use App\Mail\InvoiceMail;
use App\Models\Invoice;
use App\Models\Project;
use App\Services\InvoicePdfService;
use App\Services\InvoiceService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Mail;
use RuntimeException;

class InvoiceController extends Controller
{
    public function __construct(
        private readonly InvoiceService $invoices,
        private readonly InvoicePdfService $pdf,
    ) {
    }

    public function index(Request $request, Project $project): JsonResponse
    {
        $this->authorize('viewAny', [Invoice::class, $project]);

        $request->validate([
            'tax_treatment' => ['nullable', 'in:not_taxable,taxable_no_vat,taxable_with_vat'],
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date', 'after_or_equal:from'],
            'status' => ['nullable', 'in:draft,sent,paid,cancelled'],
        ]);

        $perPage = min(max((int) $request->input('per_page', 25), 1), 100);

        $filters = $request->only(['tax_treatment', 'from', 'to', 'status']);

        return $this->paginated(
            $this->invoices->list($project, $perPage, $filters),
            InvoiceResource::class,
        );
    }

    public function store(StoreInvoiceRequest $request, Project $project): JsonResponse
    {
        $invoice = $this->invoices->create(
            $project,
            $request->validated(),
            $request->user(),
        );

        return $this->created(
            data: new InvoiceResource($invoice),
            message: 'Invoice created.',
        );
    }

    public function show(Project $project, Invoice $invoice): JsonResponse
    {
        $this->authorize('view', $invoice);
        $this->ensureBelongs($project, $invoice);

        return $this->success(
            data: new InvoiceResource(
                $invoice->load(['client', 'currency', 'bankAccount.currency', 'items', 'createdBy']),
            ),
        );
    }

    public function update(UpdateInvoiceRequest $request, Project $project, Invoice $invoice): JsonResponse
    {
        $this->ensureBelongs($project, $invoice);

        try {
            $invoice = $this->invoices->update($invoice, $request->validated());
        } catch (RuntimeException $e) {
            return $this->error(code: 'INVALID_STATE', message: $e->getMessage(), status: 409);
        }

        return $this->success(
            data: new InvoiceResource($invoice),
            message: 'Invoice updated.',
        );
    }

    public function destroy(Project $project, Invoice $invoice): JsonResponse
    {
        $this->authorize('delete', $invoice);
        $this->ensureBelongs($project, $invoice);

        try {
            $this->invoices->delete($invoice);
        } catch (RuntimeException $e) {
            return $this->error(code: 'INVALID_STATE', message: $e->getMessage(), status: 409);
        }

        return $this->success(data: null, message: 'Invoice deleted.');
    }

    public function markSent(Project $project, Invoice $invoice): JsonResponse
    {
        return $this->transition($project, $invoice, fn () => $this->invoices->markSent($invoice));
    }

    public function markPaid(Project $project, Invoice $invoice): JsonResponse
    {
        return $this->transition($project, $invoice, fn () => $this->invoices->markPaid($invoice));
    }

    public function markCancelled(Project $project, Invoice $invoice): JsonResponse
    {
        return $this->transition($project, $invoice, fn () => $this->invoices->markCancelled($invoice));
    }

    public function pdf(Request $request, Project $project, Invoice $invoice): Response
    {
        $this->authorize('view', $invoice);
        $this->ensureBelongs($project, $invoice);

        $binary = $this->pdf->render($invoice->load(['client', 'currency', 'bankAccount.currency', 'project', 'items']));
        $disposition = $request->boolean('download') ? 'attachment' : 'inline';
        $filename = "INV-{$invoice->invoice_number}.pdf";

        return response($binary, 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => sprintf('%s; filename="%s"', $disposition, $filename),
            'Cache-Control' => 'private, max-age=0, no-store',
        ]);
    }

    public function email(SendInvoiceEmailRequest $request, Project $project, Invoice $invoice): JsonResponse
    {
        $this->ensureBelongs($project, $invoice);

        $invoice->load(['client', 'currency', 'bankAccount.currency', 'project', 'items']);
        $binary = $this->pdf->render($invoice);

        Mail::send(new InvoiceMail(
            invoice: $invoice,
            recipientEmail: $request->validated('to'),
            ccEmails: $request->validated('cc') ?? [],
            emailSubject: $request->validated('subject'),
            body: $request->validated('body'),
            pdfBinary: $binary,
            sender: $request->user(),
        ));

        // Auto-bump from Draft → Sent on first email.
        if ($invoice->status->value === 'draft') {
            $invoice = $this->invoices->markSent($invoice);
        }

        return $this->success(
            data: new InvoiceResource($invoice->fresh(['client', 'currency', 'bankAccount.currency', 'items'])),
            message: 'Invoice sent.',
        );
    }

    private function transition(Project $project, Invoice $invoice, \Closure $action): JsonResponse
    {
        $this->authorize('transitionStatus', $invoice);
        $this->ensureBelongs($project, $invoice);

        try {
            $invoice = $action();
        } catch (RuntimeException $e) {
            return $this->error(code: 'INVALID_TRANSITION', message: $e->getMessage(), status: 409);
        }

        return $this->success(
            data: new InvoiceResource(
                $invoice->fresh(['client', 'currency', 'bankAccount.currency', 'items']),
            ),
            message: 'Invoice updated.',
        );
    }

    private function ensureBelongs(Project $project, Invoice $invoice): void
    {
        abort_unless($invoice->project_id === $project->id, 404, 'Invoice not found for this project.');
    }
}
