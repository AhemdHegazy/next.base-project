<?php

namespace App\Mail;

use App\Models\Project;
use Carbon\Carbon;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class NextPaymentDueMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public Project $project,
        public Carbon $dueDate,
    ) {
    }

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: "Upcoming payment due: {$this->project->code}",
        );
    }

    public function content(): Content
    {
        $amountPiasters = $this->project->next_payment_value_piasters ?? 0;
        $amountEgp = number_format($amountPiasters / 100, 2);

        return new Content(
            view: 'emails.payments.next-payment-due',
            with: [
                'projectCode' => $this->project->code,
                'projectName' => $this->project->name,
                'dueDate' => $this->dueDate->toDateString(),
                'amountEgp' => $amountEgp,
                'projectUrl' => "/accountant/projects/{$this->project->id}",
            ],
        );
    }

    public function attachments(): array
    {
        return [];
    }
}
