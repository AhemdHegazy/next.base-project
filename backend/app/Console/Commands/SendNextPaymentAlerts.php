<?php

namespace App\Console\Commands;

use App\Mail\NextPaymentDueMail;
use App\Models\Project;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Mail;

class SendNextPaymentAlerts extends Command
{
    protected $signature = 'payments:send-next-payment-alerts';

    protected $description = 'Send email alerts for projects with a next payment due today';

    public function handle(): int
    {
        $today = Carbon::today()->toDateString();

        $projects = Project::with('accountants')
            ->whereDate('next_payment_date', $today)
            ->whereNull('next_payment_alert_sent_at')
            ->get();

        if ($projects->isEmpty()) {
            $this->info('No payment alerts to send.');

            return self::SUCCESS;
        }

        $adminEmails = User::where('role', 'admin')->pluck('email')->filter()->all();

        $sent = 0;

        foreach ($projects as $project) {
            $recipients = $adminEmails;

            foreach ($project->accountants as $accountant) {
                if ($accountant->email) {
                    $recipients[] = $accountant->email;
                }
            }

            $recipients = array_unique(array_values(array_filter($recipients)));

            if (empty($recipients)) {
                $this->warn("Project {$project->code}: no recipients found, skipping.");

                continue;
            }

            foreach ($recipients as $email) {
                Mail::to($email)->send(
                    new NextPaymentDueMail($project, Carbon::parse($today))
                );
            }

            $project->update(['next_payment_alert_sent_at' => now()]);
            $sent++;
        }

        $this->info("Sent {$sent} payment alert(s).");

        return self::SUCCESS;
    }
}
