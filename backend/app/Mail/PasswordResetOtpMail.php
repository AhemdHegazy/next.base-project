<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Queue\SerializesModels;

class PasswordResetOtpMail extends Mailable
{
    use Queueable, SerializesModels;

    public $otp;
    public $userName;

    /**
     * Create a new message instance.
     */
    public function __construct(string $otp, ?string $userName = null)
    {
        $this->otp = $otp;
        $this->userName = $userName;
    }

    /**
     * Get the message envelope.
     */
    public function envelope(): \Illuminate\Mail\Mailables\Envelope
    {
        return new \Illuminate\Mail\Mailables\Envelope(
            subject: 'إعادة تعيين كلمة المرور — رحلة المعرفة بمهارات المستقبل',
        );
    }

    /**
     * Get the message content definition.
     */
    public function content(): \Illuminate\Mail\Mailables\Content
    {
        return new \Illuminate\Mail\Mailables\Content(
            view: 'emails.auth.reset-password-otp',
            with: [
                'otp' => $this->otp,
                'userName' => $this->userName,
                'expiresMinutes' => 10,
            ],
        );
    }

    /**
     * Build the message (backward compatibility).
     */
    public function build()
    {
        return $this->subject('إعادة تعيين كلمة المرور — رحلة المعرفة بمهارات المستقبل')
                    ->view('emails.auth.reset-password-otp', [
                        'otp' => $this->otp,
                        'userName' => $this->userName,
                        'expiresMinutes' => 10,
                    ]);
    }
}
