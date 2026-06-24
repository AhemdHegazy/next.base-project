<?php

namespace App\Mail;

use App\Models\Invoice;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Address;
use Illuminate\Mail\Mailables\Attachment;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

/**
 * Outgoing invoice email — admin-typed subject + body, with the
 * generated PDF binary attached as `INV-{number}.pdf`. The PDF
 * binary is passed in pre-rendered (the controller already calls
 * InvoicePdfService) so the queue job stays lightweight.
 */
class InvoiceMail extends Mailable
{
    use Queueable, SerializesModels;

    /**
     * @param  array<int, string>  $cc
     */
    public function __construct(
        public Invoice $invoice,
        public string $to,
        public array $cc,
        public string $subject,
        public string $body,
        public string $pdfBinary,
    ) {
    }

    public function envelope(): Envelope
    {
        return new Envelope(
            to: [new Address($this->to)],
            cc: array_map(fn (string $email) => new Address($email), $this->cc),
            subject: $this->subject,
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.invoice',
            with: [
                'body' => $this->body,
                'invoice' => $this->invoice,
            ],
        );
    }

    /**
     * @return array<int, Attachment>
     */
    public function attachments(): array
    {
        return [
            Attachment::fromData(fn () => $this->pdfBinary, "INV-{$this->invoice->invoice_number}.pdf")
                ->withMime('application/pdf'),
        ];
    }
}
