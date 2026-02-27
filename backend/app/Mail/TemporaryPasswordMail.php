<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Queue\SerializesModels;

class TemporaryPasswordMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public string $temporaryPassword,
        public string $userName
    ) {
    }

    public function build()
    {
        return $this->subject('Your Temporary Password')
            ->view('emails.admin.temporary-password', [
                'temporaryPassword' => $this->temporaryPassword,
                'userName' => $this->userName,
            ]);
    }
}
