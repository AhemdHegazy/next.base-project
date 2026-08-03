<?php

namespace App\Mail;

use App\Models\PassportRecord;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Storage;

class BadgeIssuedMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(public PassportRecord $record) {}

    public function build()
    {
        $record = $this->record->loadMissing('student', 'category');

        return $this->subject('تم حصولك على بادج المعرفة بمهارات المستقبل')
            ->view('emails.passport.badge', [
                'name'        => $record->student?->name ?? '',
                'badgeUrl'    => $record->badge_path
                    ? Storage::disk('public')->url($record->badge_path)
                    : null,
                'passportUrl' => rtrim((string) config('app.frontend_url'), '/').'/passport/'.$record->uuid,
            ]);
    }
}
