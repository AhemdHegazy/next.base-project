<?php

namespace App\Mail;

use App\Models\Invoice;
use App\Models\User;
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
 *
 * The From display name is always the company. Reply-To and the
 * body sign-off stay the logged-in sender (admin or accountant).
 */
class InvoiceMail extends Mailable
{
    use Queueable, SerializesModels;

    public const FROM_NAME = 'Rigid Engineering Consultants';

    /**
     * @param  array<int, string>  $ccEmails
     */
    public function __construct(
        public Invoice $invoice,
        public string $recipientEmail,
        public array $ccEmails,
        public string $emailSubject,
        public string $body,
        public string $pdfBinary,
        public User $sender,
    ) {
    }

    public function envelope(): Envelope
    {
        $senderName = $this->sender->name ?: $this->sender->email;

        return new Envelope(
            from: new Address($this->sender->email, self::FROM_NAME),
            replyTo: [new Address($this->sender->email, $senderName)],
            to: [new Address($this->recipientEmail)],
            cc: array_map(fn (string $email) => new Address($email), $this->ccEmails),
            subject: $this->emailSubject,
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.invoice',
            with: [
                'body' => $this->body,
                'invoice' => $this->invoice,
                'senderName' => $this->sender->name ?: $this->sender->email,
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
