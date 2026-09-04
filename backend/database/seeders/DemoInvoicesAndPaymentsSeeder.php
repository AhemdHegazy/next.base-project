<?php

namespace Database\Seeders;

use App\Models\BankAccount;
use App\Models\Currency;
use App\Models\Invoice;
use App\Models\Project;
use App\Models\ProjectPayment;
use App\Models\User;
use App\Services\InvoiceService;
use App\Services\ProjectPaymentService;
use Illuminate\Database\Seeder;

/**
 * Demo invoices (all four statuses: draft / sent / paid / cancelled, across
 * EGP, SAR and USD) and project payments. Invoices are built THROUGH
 * InvoiceService::create so item amounts, subtotal, VAT and total are
 * computed exactly as production does, then transitioned via the service's
 * state methods. Payments go through ProjectPaymentService::record.
 *
 * Money note: invoice item/total columns are in the invoice currency's
 * minor units (×100). project_payments.amount_piasters is ALWAYS piasters
 * (EGP × 100) — it is measured against contract_price_piasters.
 *
 * BREACH 3 (DEMO-OC1): three standalone collected payments sum to
 * 12_000_000 piasters against a 10_000_000 contract → over-collected.
 *
 * Idempotent: invoices skipped when (project_id, invoice_number) exists;
 * payments skipped when a payment with the same demo `note` exists.
 */
class DemoInvoicesAndPaymentsSeeder extends Seeder
{
    public function run(): void
    {
        /** @var InvoiceService $invoices */
        $invoices = app(InvoiceService::class);
        /** @var ProjectPaymentService $payments */
        $payments = app(ProjectPaymentService::class);

        $creator = User::where('email', 'accountant@cyclecraft.local')->first()
            ?? User::where('email', 'admin@cyclecraft.local')->first();

        if ($creator === null) {
            return;
        }

        foreach ($this->invoiceSpecs() as $spec) {
            $this->seedInvoice($invoices, $creator, $spec);
        }

        foreach ($this->paymentSpecs() as $spec) {
            $this->seedPayment($payments, $creator, $spec);
        }
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function invoiceSpecs(): array
    {
        return [
            // DEMO-OC1 (AE / USD)
            ['project' => 'DEMO-OC1', 'number' => 'INV-OC1-001', 'currency' => 'USD',
                'subject' => 'Mobilisation', 'date' => '2026-03-15', 'status' => 'paid',
                'vat' => false, 'vat_percent' => 0,
                'items' => [['Mobilisation fee', 100_000, 100]]],
            ['project' => 'DEMO-OC1', 'number' => 'INV-OC1-002', 'currency' => 'USD',
                'subject' => 'Progress claim 1', 'date' => '2026-05-15', 'status' => 'sent',
                'vat' => false, 'vat_percent' => 0,
                'items' => [['Progress 50%', 200_000, 50]]],

            // DEMO-HL1 (EG / EGP) — one VAT invoice, one draft
            ['project' => 'DEMO-HL1', 'number' => 'INV-HL1-001', 'currency' => 'EGP',
                'subject' => 'Design milestone 1', 'date' => '2026-04-05', 'status' => 'paid',
                'vat' => true, 'vat_percent' => 14,
                'items' => [['Design milestone 1', 3_000_000, 100]]],
            ['project' => 'DEMO-HL1', 'number' => 'INV-HL1-002', 'currency' => 'EGP',
                'subject' => 'Design milestone 2', 'date' => '2026-06-05', 'status' => 'draft',
                'vat' => false, 'vat_percent' => 0,
                'items' => [['Design milestone 2', 2_000_000, 50]]],

            // DEMO-EP1 (SA / SAR) — one sent (VAT 15%), one cancelled
            ['project' => 'DEMO-EP1', 'number' => 'INV-EP1-001', 'currency' => 'SAR',
                'subject' => 'Concrete package', 'date' => '2026-05-02', 'status' => 'sent',
                'vat' => true, 'vat_percent' => 15,
                'items' => [['Concrete design package', 500_000, 80]]],
            ['project' => 'DEMO-EP1', 'number' => 'INV-EP1-002', 'currency' => 'SAR',
                'subject' => 'Cancelled scope', 'date' => '2026-05-20', 'status' => 'cancelled',
                'vat' => false, 'vat_percent' => 0,
                'items' => [['Withdrawn scope item', 100_000, 100]]],

            // DEMO-CP1 (EG / EGP) — settled
            ['project' => 'DEMO-CP1', 'number' => 'INV-CP1-001', 'currency' => 'EGP',
                'subject' => 'Final invoice', 'date' => '2026-05-10', 'status' => 'paid',
                'vat' => true, 'vat_percent' => 14,
                'items' => [['Final settlement', 5_000_000, 100]]],
        ];
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function paymentSpecs(): array
    {
        return [
            // BREACH 3: 5M + 4M + 3M = 12M piasters > 10M contract (standalone).
            ['project' => 'DEMO-OC1', 'note' => 'DEMO-PAY-OC1-1', 'amount' => 5_000_000, 'paid_on' => '2026-03-20', 'collected' => true],
            ['project' => 'DEMO-OC1', 'note' => 'DEMO-PAY-OC1-2', 'amount' => 4_000_000, 'paid_on' => '2026-04-25', 'collected' => true],
            ['project' => 'DEMO-OC1', 'note' => 'DEMO-PAY-OC1-3', 'amount' => 3_000_000, 'paid_on' => '2026-05-28', 'collected' => true],

            // Healthy: one collected (linked to the paid invoice) + one draft.
            ['project' => 'DEMO-HL1', 'note' => 'DEMO-PAY-HL1-1', 'amount' => 2_500_000, 'paid_on' => '2026-04-10', 'collected' => true, 'invoice' => 'INV-HL1-001'],
            ['project' => 'DEMO-HL1', 'note' => 'DEMO-PAY-HL1-2', 'amount' => 1_000_000, 'paid_on' => '2026-06-01', 'collected' => false],

            // Completed: fully settled.
            ['project' => 'DEMO-CP1', 'note' => 'DEMO-PAY-CP1-1', 'amount' => 7_000_000, 'paid_on' => '2026-05-15', 'collected' => true, 'invoice' => 'INV-CP1-001'],

            // Over-estimated-price project: a partial collection.
            ['project' => 'DEMO-EP1', 'note' => 'DEMO-PAY-EP1-1', 'amount' => 1_500_000, 'paid_on' => '2026-05-05', 'collected' => true],
        ];
    }

    /**
     * @param  array<string, mixed>  $spec
     */
    private function seedInvoice(InvoiceService $invoices, User $creator, array $spec): void
    {
        $project = Project::where('code', $spec['project'])->first();
        if ($project === null || $project->client_id === null) {
            return;
        }

        $exists = Invoice::where('project_id', $project->id)
            ->where('invoice_number', $spec['number'])
            ->exists();
        if ($exists) {
            return;
        }

        $currency = Currency::where('code', $spec['currency'])->first();
        if ($currency === null) {
            return;
        }
        $bankId = BankAccount::where('currency_id', $currency->id)->value('id');

        $items = array_map(static fn (array $i): array => [
            'description' => $i[0],
            'lump_sum_minor_units' => $i[1],
            'billing_percent' => $i[2],
        ], $spec['items']);

        $invoice = $invoices->create($project, [
            'client_id' => $project->client_id,
            'currency_id' => $currency->id,
            'bank_account_id' => $bankId,
            'invoice_number' => $spec['number'],
            'subject' => $spec['subject'],
            'invoice_date' => $spec['date'],
            'taxable' => true,
            'vat_applicable' => $spec['vat'],
            'vat_percent' => $spec['vat_percent'],
            'items' => $items,
        ], $creator);

        // Transition from the Draft the service created into the target state.
        match ($spec['status']) {
            'sent' => $invoices->markSent($invoice),
            'paid' => $invoices->markPaid($invoices->markSent($invoice)),
            'cancelled' => $invoices->markCancelled($invoice),
            default => null, // draft — leave as-is
        };
    }

    /**
     * @param  array<string, mixed>  $spec
     */
    private function seedPayment(ProjectPaymentService $payments, User $creator, array $spec): void
    {
        $project = Project::where('code', $spec['project'])->first();
        if ($project === null) {
            return;
        }

        $exists = ProjectPayment::where('project_id', $project->id)
            ->where('note', $spec['note'])
            ->exists();
        if ($exists) {
            return;
        }

        $invoiceId = null;
        if (! empty($spec['invoice'])) {
            $invoiceId = Invoice::where('project_id', $project->id)
                ->where('invoice_number', $spec['invoice'])
                ->value('id');
        }

        $payments->record($project, [
            'amount_piasters' => $spec['amount'],
            'paid_on' => $spec['paid_on'],
            'collected' => $spec['collected'],
            'invoice_id' => $invoiceId,
            'note' => $spec['note'],
        ], $creator);
    }
}
