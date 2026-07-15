<?php

namespace App\Notifications;

use App\Models\ReportLink;
use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class ReportLinkNotification extends Notification
{
    use Queueable;

    /** @param array<int,string> $channels */
    public function __construct(
        public ReportLink $reportLink,
        public array $channels = ['database'],
    ) {}

    /** @return array<int,string> */
    public function via(object $notifiable): array
    {
        return $this->channels;
    }

    public function toMail(object $notifiable): MailMessage
    {
        $mail = (new MailMessage)
            ->subject('تقرير جديد: '.$this->reportLink->title)
            ->greeting('مرحباً '.($notifiable->name ?? ''))
            ->line('تمت إضافة تقرير جديد:')
            ->line($this->reportLink->title);

        if ($this->reportLink->description) {
            $mail->line($this->reportLink->description);
        }

        return $mail
            ->action('فتح التقرير', $this->reportLink->link)
            ->line('شكراً لك.');
    }

    /** @return array<string,mixed> */
    public function toArray(object $notifiable): array
    {
        return [
            'type'           => 'report_link',
            'report_link_id' => $this->reportLink->id,
            'title'          => $this->reportLink->title,
            'description'    => $this->reportLink->description,
            'link'           => $this->reportLink->link,
        ];
    }
}
