<?php

namespace Tests\Feature\Invoice;

use App\Enums\InvoiceStatus;
use App\Models\Client;
use App\Models\Currency;
use App\Models\FeatureFlag;
use App\Models\Invoice;
use App\Models\Project;
use App\Models\ProjectPayment;
use App\Models\User;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

/**
 * Invoice ↔ payment status stays in lockstep:
 *  - creating an invoice always writes a linked draft payment
 *  - mark-paid collects that draft
 *  - collecting the payment marks the invoice Paid
 */
class InvoicePaymentSyncTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private Project $project;

    private Currency $egp;

    private Client $client;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(FeatureFlagSeeder::class);
        FeatureFlag::where('key', 'invoicing')->update(['is_enabled' => true]);
        FeatureFlag::where('key', 'accounting')->update(['is_enabled' => true]);

        $this->admin = User::create([
            'name' => 'Admin',
            'email' => 'admin-'.uniqid().'@example.com',
            'password' => Hash::make('password'),
            'role' => 'admin',
        ]);

        $this->egp = Currency::create([
            'code' => 'EGP',
            'name' => 'Egyptian Pound',
            'symbol' => 'E£',
            'decimals' => 2,
            'is_default' => true,
            'is_active' => true,
        ]);

        $this->client = Client::factory()->create();
        $this->project = Project::factory()->create([
            'client_id' => $this->client->id,
        ]);
    }

    public function test_create_invoice_with_draft_payment_flag_writes_uncollected_linked_payment(): void
    {
        $response = $this->asAdmin()
            ->postJson("/api/v1/projects/{$this->project->id}/invoices", $this->invoicePayload([
                'create_draft_payment' => true,
            ]));

        $response->assertCreated();
        $invoiceId = $response->json('data.id');
        $this->assertNotNull($invoiceId);

        $this->assertDatabaseHas('project_payments', [
            'project_id' => $this->project->id,
            'invoice_id' => $invoiceId,
            'amount_piasters' => 200_000,
            'collected' => false,
        ]);
    }

    public function test_create_invoice_always_creates_a_linked_draft_payment(): void
    {
        $response = $this->asAdmin()
            ->postJson("/api/v1/projects/{$this->project->id}/invoices", $this->invoicePayload([
                'create_draft_payment' => false,
            ]));

        $response->assertCreated();
        $invoiceId = $response->json('data.id');

        $this->assertDatabaseHas('project_payments', [
            'project_id' => $this->project->id,
            'invoice_id' => $invoiceId,
            'amount_piasters' => 200_000,
            'collected' => false,
        ]);
    }

    public function test_marking_invoice_paid_collects_linked_draft_payment(): void
    {
        $invoice = $this->createInvoiceViaApi();
        $payment = ProjectPayment::query()->where('invoice_id', $invoice->id)->first();
        $this->assertNotNull($payment);
        $this->assertFalse($payment->collected);

        $this->asAdmin()
            ->postJson("/api/v1/projects/{$this->project->id}/invoices/{$invoice->id}/mark-paid")
            ->assertOk()
            ->assertJsonPath('data.status', InvoiceStatus::Paid->value);

        $this->assertTrue($payment->fresh()->collected);
    }

    public function test_collecting_draft_payment_marks_linked_invoice_paid(): void
    {
        $invoice = $this->createInvoiceViaApi();
        $payment = ProjectPayment::query()->where('invoice_id', $invoice->id)->first();
        $this->assertNotNull($payment);
        $this->assertSame(InvoiceStatus::Draft, $invoice->fresh()->status);

        $this->asAdmin()
            ->postJson("/api/v1/projects/{$this->project->id}/payments/{$payment->id}/collect")
            ->assertOk()
            ->assertJsonPath('data.collected', true);

        $invoice->refresh();
        $this->assertSame(InvoiceStatus::Paid, $invoice->status);
        $this->assertNotNull($invoice->paid_at);
    }

    public function test_second_assigned_accountant_can_create_and_view_invoice(): void
    {
        $first = $this->makeAccountant('first-acc@regd.test');
        $second = $this->makeAccountant('second-acc@regd.test');
        $this->project->update(['accountant_id' => $first->id]);
        $this->project->accountants()->sync([$first->id, $second->id]);

        $invoiceId = $this->asUser($second)
            ->postJson("/api/v1/projects/{$this->project->id}/invoices", $this->invoicePayload([
                'invoice_number' => 'INV-SECOND-ACC',
            ]))
            ->assertCreated()
            ->json('data.id');

        $this->asUser($second)
            ->getJson("/api/v1/projects/{$this->project->id}/invoices/{$invoiceId}")
            ->assertOk()
            ->assertJsonPath('data.invoice_number', 'INV-SECOND-ACC');
    }

    public function test_unassigned_accountant_cannot_create_or_view_invoice(): void
    {
        $assigned = $this->makeAccountant('assigned-acc@regd.test');
        $outsider = $this->makeAccountant('outsider-acc@regd.test');
        $this->project->update(['accountant_id' => $assigned->id]);
        $this->project->accountants()->sync([$assigned->id]);

        $this->asUser($outsider)
            ->postJson("/api/v1/projects/{$this->project->id}/invoices", $this->invoicePayload([
                'invoice_number' => 'INV-OUTSIDER',
            ]))
            ->assertForbidden();

        $invoice = $this->createInvoiceViaApi();

        $this->asUser($outsider)
            ->getJson("/api/v1/projects/{$this->project->id}/invoices/{$invoice->id}")
            ->assertForbidden();
    }

    public function test_recording_payment_as_draft_does_not_mark_invoice_paid(): void
    {
        $invoice = Invoice::create([
            'project_id' => $this->project->id,
            'client_id' => $this->client->id,
            'currency_id' => $this->egp->id,
            'invoice_number' => 'INV-DRAFT-PAY',
            'subject' => 'Existing invoice',
            'invoice_date' => '2026-08-23',
            'subtotal_minor_units' => 150_000,
            'vat_minor_units' => 0,
            'total_minor_units' => 150_000,
            'status' => InvoiceStatus::Draft->value,
        ]);

        $this->asAdmin()
            ->postJson("/api/v1/projects/{$this->project->id}/payments", [
                'amount_piasters' => 150_000,
                'paid_on' => '2026-08-23',
                'collected' => false,
                'invoice_id' => $invoice->id,
            ])
            ->assertCreated()
            ->assertJsonPath('data.collected', false);

        $this->assertSame(InvoiceStatus::Draft, $invoice->fresh()->status);
    }

    /**
     * @param  array<string, mixed>  $overrides
     * @return array<string, mixed>
     */
    private function invoicePayload(array $overrides = []): array
    {
        return array_merge([
            'client_id' => $this->client->id,
            'currency_id' => $this->egp->id,
            'invoice_number' => 'INV-SYNC-1',
            'subject' => 'Sync test',
            'invoice_date' => '2026-08-23',
            'taxable' => false,
            'vat_applicable' => false,
            'items' => [
                [
                    'description' => 'Work',
                    'lump_sum_minor_units' => 200_000,
                    'billing_percent' => 100,
                ],
            ],
        ], $overrides);
    }

    private function createInvoiceViaApi(): Invoice
    {
        $id = $this->asAdmin()
            ->postJson("/api/v1/projects/{$this->project->id}/invoices", $this->invoicePayload([
                'create_draft_payment' => true,
            ]))
            ->assertCreated()
            ->json('data.id');

        return Invoice::query()->findOrFail($id);
    }

    private function asAdmin(): self
    {
        return $this->asUser($this->admin);
    }

    private function asUser(User $user): self
    {
        auth()->forgetGuards();
        app('tymon.jwt')->unsetToken();

        return $this->withHeaders([
            'Authorization' => 'Bearer '.JWTAuth::fromUser($user),
        ]);
    }

    private function makeAccountant(string $email): User
    {
        return User::create([
            'name' => $email,
            'email' => $email,
            'password' => Hash::make('password'),
            'role' => 'accountant',
        ]);
    }
}
