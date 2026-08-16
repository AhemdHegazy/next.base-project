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
        $name = trim((string) ($notifiable->name ?? ''));

        $mail = (new MailMessage)
            ->subject('إضافة تقرير جديد: '.$this->reportLink->title)
            ->greeting($name !== '' ? 'السلام عليكم '.$name : 'السلام عليكم')
            ->line('تمت إضافة تقرير جديد إلى منصة رحلة المعرفة بمهارات المستقبل بعنوان «'
                .$this->reportLink->title.'».');

        if ($this->reportLink->description) {
            $mail->line($this->reportLink->description);
        }

        return $mail
            ->line('يمكنكم الاطّلاع على التقرير كاملًا عبر الزرّ أدناه، وهو متاح أيضًا من صفحة «روابط التقارير» في حسابكم.')
            ->action('فتح التقرير', $this->reportLink->link)
            ->line('هذه رسالة آلية من منصة رحلة المعرفة بمهارات المستقبل، ولا حاجة للردّ عليها.')
            ->salutation('مع تحيات فريق رحلة المعرفة بمهارات المستقبل');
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
