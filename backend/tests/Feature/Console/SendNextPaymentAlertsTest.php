<?php

namespace Tests\Feature\Console;

use App\Models\Project;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class SendNextPaymentAlertsTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;
    private User $admin2;
    private User $accountant;
    private User $regularUser;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = User::create([
            'name' => 'Admin',
            'email' => 'admin@regd.test',
            'password' => Hash::make('password'),
            'role' => 'admin',
        ]);

        $this->admin2 = User::create([
            'name' => 'Admin 2',
            'email' => 'admin2@regd.test',
            'password' => Hash::make('password'),
            'role' => 'admin',
        ]);

        $this->accountant = User::create([
            'name' => 'Accountant',
            'email' => 'accountant@regd.test',
            'password' => Hash::make('password'),
            'role' => 'accountant',
        ]);

        $this->regularUser = User::create([
            'name' => 'Engineer',
            'email' => 'eng@regd.test',
            'password' => Hash::make('password'),
            'role' => 'user',
        ]);
    }

    public function test_sends_alert_for_due_today_fresh_project(): void
    {
        Mail::fake();

        $project = Project::factory()->create([
            'accountant_id' => $this->accountant->id,
            'next_payment_date' => today(),
            'next_payment_value_piasters' => 250_000_00,
            'next_payment_alert_sent_at' => null,
        ]);

        $this->artisan('payments:send-next-payment-alerts')
            ->expectsOutput('Sent 1 payment alert(s).')
            ->assertSuccessful();

        Mail::assertSent(\App\Mail\NextPaymentDueMail::class, 3);

        Mail::assertSent(\App\Mail\NextPaymentDueMail::class, function ($mail) use ($project) {
            return $mail->hasTo($this->accountant->email)
                && $mail->project->is($project);
        });

        Mail::assertSent(\App\Mail\NextPaymentDueMail::class, function ($mail) {
            return $mail->hasTo($this->admin->email);
        });

        Mail::assertSent(\App\Mail\NextPaymentDueMail::class, function ($mail) {
            return $mail->hasTo($this->admin2->email);
        });

        $this->assertNotNull($project->fresh()->next_payment_alert_sent_at);
    }

    public function test_sends_to_every_assigned_accountant(): void
    {
        Mail::fake();

        $second = User::create([
            'name' => 'Second Accountant',
            'email' => 'accountant2@regd.test',
            'password' => Hash::make('password'),
            'role' => 'accountant',
        ]);

        $project = Project::factory()->create([
            'accountant_id' => $this->accountant->id,
            'next_payment_date' => today(),
            'next_payment_value_piasters' => 250_000_00,
            'next_payment_alert_sent_at' => null,
        ]);
        $project->accountants()->syncWithoutDetaching([$second->id]);

        $this->artisan('payments:send-next-payment-alerts')
            ->expectsOutput('Sent 1 payment alert(s).')
            ->assertSuccessful();

        Mail::assertSent(\App\Mail\NextPaymentDueMail::class, 4);

        Mail::assertSent(\App\Mail\NextPaymentDueMail::class, function ($mail) use ($project) {
            return $mail->hasTo($this->accountant->email)
                && $mail->project->is($project);
        });

        Mail::assertSent(\App\Mail\NextPaymentDueMail::class, function ($mail) use ($project, $second) {
            return $mail->hasTo($second->email)
                && $mail->project->is($project);
        });
    }

    public function test_does_not_resend_already_alerted_project(): void
    {
        Mail::fake();

        Project::factory()->create([
            'accountant_id' => $this->accountant->id,
            'next_payment_date' => today(),
            'next_payment_value_piasters' => 100_000_00,
            'next_payment_alert_sent_at' => now(),
        ]);

        $this->artisan('payments:send-next-payment-alerts')
            ->expectsOutput('No payment alerts to send.')
            ->assertSuccessful();

        Mail::assertNothingSent();
    }

    public function test_does_not_send_for_future_payment_date(): void
    {
        Mail::fake();

        Project::factory()->create([
            'accountant_id' => $this->accountant->id,
            'next_payment_date' => now()->addDays(7),
            'next_payment_value_piasters' => 100_000_00,
        ]);

        $this->artisan('payments:send-next-payment-alerts')
            ->expectsOutput('No payment alerts to send.')
            ->assertSuccessful();

        Mail::assertNothingSent();
    }

    public function test_does_not_send_for_past_payment_date(): void
    {
        Mail::fake();

        Project::factory()->create([
            'accountant_id' => $this->accountant->id,
            'next_payment_date' => now()->subDay(),
            'next_payment_value_piasters' => 100_000_00,
        ]);

        $this->artisan('payments:send-next-payment-alerts')
            ->expectsOutput('No payment alerts to send.')
            ->assertSuccessful();

        Mail::assertNothingSent();
    }

    public function test_sends_to_admins_even_without_accountant(): void
    {
        Mail::fake();

        Project::factory()->create([
            'accountant_id' => null,
            'next_payment_date' => today(),
            'next_payment_value_piasters' => 100_000_00,
        ]);

        $this->artisan('payments:send-next-payment-alerts')
            ->expectsOutput('Sent 1 payment alert(s).')
            ->assertSuccessful();

        Mail::assertSent(\App\Mail\NextPaymentDueMail::class, 2);

        Mail::assertSent(\App\Mail\NextPaymentDueMail::class, function ($mail) {
            return $mail->hasTo($this->admin->email);
        });

        Mail::assertSent(\App\Mail\NextPaymentDueMail::class, function ($mail) {
            return $mail->hasTo($this->admin2->email);
        });
    }

    public function test_handles_multiple_projects_due_today(): void
    {
        Mail::fake();

        Project::factory()->count(3)->create([
            'accountant_id' => $this->accountant->id,
            'next_payment_date' => today(),
            'next_payment_value_piasters' => 100_000_00,
        ]);

        $this->artisan('payments:send-next-payment-alerts')
            ->expectsOutput('Sent 3 payment alert(s).')
            ->assertSuccessful();

        Mail::assertSent(\App\Mail\NextPaymentDueMail::class, 9);
    }
}
