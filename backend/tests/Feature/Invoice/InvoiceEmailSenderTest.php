<?php

namespace Tests\Feature\Invoice;

use App\Enums\InvoiceStatus;
use App\Mail\InvoiceMail;
use App\Models\Client;
use App\Models\Currency;
use App\Models\FeatureFlag;
use App\Models\Invoice;
use App\Models\Project;
use App\Models\User;
use App\Services\InvoicePdfService;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

class InvoiceEmailSenderTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private User $accountant;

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
            'name' => 'Mohamed Ragab',
            'email' => 'admin-sender@example.com',
            'password' => Hash::make('password'),
            'role' => 'admin',
        ]);

        $this->accountant = User::create([
            'name' => 'Sara Accountant',
            'email' => 'accountant-sender@example.com',
            'password' => Hash::make('password'),
            'role' => 'accountant',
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
            'accountant_id' => $this->accountant->id,
        ]);

        $this->mock(InvoicePdfService::class, function ($mock): void {
            $mock->shouldReceive('render')->andReturn('%PDF-fake');
        });
    }

    public function test_admin_email_uses_company_from_name_and_sender_as_reply_to(): void
    {
        Mail::fake();

        $invoice = $this->makeInvoice();

        $this->asUser($this->admin)
            ->postJson("/api/v1/projects/{$this->project->id}/invoices/{$invoice->id}/email", $this->emailPayload())
            ->assertOk();

        Mail::assertSent(InvoiceMail::class, function (InvoiceMail $mail): bool {
            $mail->assertFrom($this->admin->email, InvoiceMail::FROM_NAME);
            $mail->assertHasReplyTo($this->admin->email, $this->admin->name);

            return $mail->sender->is($this->admin);
        });
    }

    public function test_assigned_accountant_email_uses_company_from_name_and_sender_as_reply_to(): void
    {
        Mail::fake();

        $invoice = $this->makeInvoice();

        $this->asUser($this->accountant)
            ->postJson("/api/v1/projects/{$this->project->id}/invoices/{$invoice->id}/email", $this->emailPayload())
            ->assertOk();

        Mail::assertSent(InvoiceMail::class, function (InvoiceMail $mail): bool {
            $mail->assertFrom($this->accountant->email, InvoiceMail::FROM_NAME);
            $mail->assertHasReplyTo($this->accountant->email, $this->accountant->name);

            return $mail->sender->is($this->accountant);
        });
    }

    private function makeInvoice(): Invoice
    {
        return Invoice::create([
            'project_id' => $this->project->id,
            'client_id' => $this->client->id,
            'currency_id' => $this->egp->id,
            'invoice_number' => 'INV-SENDER-1',
            'subject' => 'Sender test',
            'invoice_date' => '2026-08-23',
            'subtotal_minor_units' => 100_000,
            'vat_minor_units' => 0,
            'total_minor_units' => 100_000,
            'status' => InvoiceStatus::Draft->value,
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function emailPayload(): array
    {
        return [
            'to' => 'client@example.com',
            'subject' => 'Invoice INV-SENDER-1',
            'body' => 'Please find the invoice attached.',
        ];
    }

    private function asUser(User $user): self
    {
        auth()->forgetGuards();
        app('tymon.jwt')->unsetToken();

        return $this->withHeaders([
            'Authorization' => 'Bearer '.JWTAuth::fromUser($user),
        ]);
    }
}
