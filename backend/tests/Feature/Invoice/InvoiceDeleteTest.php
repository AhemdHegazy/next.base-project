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
 * DELETE /api/v1/projects/{project}/invoices/{invoice}
 *
 * Admins may delete an invoice in any status. Accountants, managers,
 * and engineers are denied. Linked payments stay but lose invoice_id.
 */
class InvoiceDeleteTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;
    private User $accountant;
    private User $manager;
    private User $engineer;
    private Project $project;
    private Currency $egp;
    private Client $client;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(FeatureFlagSeeder::class);
        FeatureFlag::where('key', 'invoicing')->update(['is_enabled' => true]);

        $this->admin = $this->makeUser('admin');
        $this->accountant = $this->makeUser('accountant');
        $this->manager = $this->makeUser('manager');
        $this->engineer = $this->makeUser('user');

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
            'accountant_id' => $this->accountant->id,
        ]);
    }

    public function test_admin_can_delete_draft_invoice(): void
    {
        $invoice = $this->makeInvoice(InvoiceStatus::Draft);

        $this->asUser($this->admin)
            ->deleteJson("/api/v1/projects/{$this->project->id}/invoices/{$invoice->id}")
            ->assertOk()
            ->assertJsonPath('success', true);

        $this->assertSoftDeleted('invoices', ['id' => $invoice->id]);
    }

    public function test_admin_can_delete_paid_invoice(): void
    {
        $invoice = $this->makeInvoice(InvoiceStatus::Paid);

        $this->asUser($this->admin)
            ->deleteJson("/api/v1/projects/{$this->project->id}/invoices/{$invoice->id}")
            ->assertOk();

        $this->assertSoftDeleted('invoices', ['id' => $invoice->id]);
    }

    public function test_admin_can_delete_sent_and_cancelled_invoices(): void
    {
        $sent = $this->makeInvoice(InvoiceStatus::Sent, 'INV-SENT');
        $cancelled = $this->makeInvoice(InvoiceStatus::Cancelled, 'INV-CAN');

        $this->asUser($this->admin)
            ->deleteJson("/api/v1/projects/{$this->project->id}/invoices/{$sent->id}")
            ->assertOk();
        $this->asUser($this->admin)
            ->deleteJson("/api/v1/projects/{$this->project->id}/invoices/{$cancelled->id}")
            ->assertOk();

        $this->assertSoftDeleted('invoices', ['id' => $sent->id]);
        $this->assertSoftDeleted('invoices', ['id' => $cancelled->id]);
    }

    public function test_deleting_invoice_unlinks_payments_but_keeps_them(): void
    {
        $invoice = $this->makeInvoice(InvoiceStatus::Paid);
        $payment = ProjectPayment::create([
            'project_id' => $this->project->id,
            'invoice_id' => $invoice->id,
            'amount_piasters' => 110_000,
            'paid_on' => '2026-08-23',
            'collected' => true,
        ]);

        $this->asUser($this->admin)
            ->deleteJson("/api/v1/projects/{$this->project->id}/invoices/{$invoice->id}")
            ->assertOk();

        $this->assertDatabaseHas('project_payments', [
            'id' => $payment->id,
            'project_id' => $this->project->id,
            'invoice_id' => null,
            'amount_piasters' => 110_000,
        ]);
    }

    public function test_assigned_accountant_cannot_delete_invoice(): void
    {
        $invoice = $this->makeInvoice(InvoiceStatus::Draft);

        $this->asUser($this->accountant)
            ->deleteJson("/api/v1/projects/{$this->project->id}/invoices/{$invoice->id}")
            ->assertForbidden();

        $this->assertDatabaseHas('invoices', [
            'id' => $invoice->id,
            'deleted_at' => null,
        ]);
    }

    public function test_manager_cannot_delete_invoice(): void
    {
        $invoice = $this->makeInvoice(InvoiceStatus::Draft);

        $this->asUser($this->manager)
            ->deleteJson("/api/v1/projects/{$this->project->id}/invoices/{$invoice->id}")
            ->assertForbidden();
    }

    public function test_engineer_cannot_delete_invoice(): void
    {
        $invoice = $this->makeInvoice(InvoiceStatus::Draft);

        $this->asUser($this->engineer)
            ->deleteJson("/api/v1/projects/{$this->project->id}/invoices/{$invoice->id}")
            ->assertForbidden();
    }

    public function test_guest_cannot_delete_invoice(): void
    {
        $invoice = $this->makeInvoice(InvoiceStatus::Draft);

        $this->deleteJson("/api/v1/projects/{$this->project->id}/invoices/{$invoice->id}")
            ->assertUnauthorized();
    }

    public function test_invoice_from_another_project_returns_404(): void
    {
        $otherProject = Project::factory()->create(['client_id' => $this->client->id]);
        $invoice = $this->makeInvoice(InvoiceStatus::Draft);

        $this->asUser($this->admin)
            ->deleteJson("/api/v1/projects/{$otherProject->id}/invoices/{$invoice->id}")
            ->assertNotFound();

        $this->assertDatabaseHas('invoices', [
            'id' => $invoice->id,
            'deleted_at' => null,
        ]);
    }

    private function makeInvoice(InvoiceStatus $status, string $number = 'INV-2026'): Invoice
    {
        return Invoice::create([
            'project_id' => $this->project->id,
            'client_id' => $this->client->id,
            'currency_id' => $this->egp->id,
            'invoice_number' => $number,
            'subject' => 'Test invoice',
            'invoice_date' => '2026-08-23',
            'subtotal_minor_units' => 100_000,
            'vat_minor_units' => 10_000,
            'total_minor_units' => 110_000,
            'status' => $status->value,
        ]);
    }

    private function makeUser(string $role): User
    {
        return User::create([
            'name' => ucfirst($role).' User',
            'email' => $role.'-'.uniqid().'@example.com',
            'password' => Hash::make('password'),
            'role' => $role,
        ]);
    }

    private function asUser(User $user): self
    {
        return $this->withHeaders([
            'Authorization' => 'Bearer '.JWTAuth::fromUser($user),
        ]);
    }
}
