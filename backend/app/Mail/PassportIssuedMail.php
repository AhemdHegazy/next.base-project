<?php

namespace App\Mail;

use App\Models\PassportRecord;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Queue\SerializesModels;

class PassportIssuedMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(public PassportRecord $record) {}

    public function build()
    {
        $record = $this->record->loadMissing('student', 'category');

        return $this->subject('صدور جواز المعرفة المهاري باسمكم')
            ->view('emails.passport.issued', [
                'name'        => $record->student?->name ?? '',
                'domain'      => $record->fields_json['domain'] ?? ($record->category?->name_ar ?? ''),
                'passportUrl' => rtrim((string) config('app.frontend_url'), '/').'/passport/'.$record->uuid,
            ]);
    }
}
