<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/**
 * One in-app (database) notification for any simple event. Optionally also emails
 * a plain-text version. Rich passport/badge emails have their own classes (P5).
 *
 * data contract (must match the manager controller + ReportLinkNotification):
 *   type, title, description, link  (+ any extra keys passed in $extra)
 */
class GenericNotification extends Notification
{
    use Queueable;

    /**
     * @param  array<int,string>  $channels  e.g. ['database'] or ['database','mail']
     * @param  array<string,mixed>  $extra  extra data keys merged into toArray()
     */
    public function __construct(
        public string $type,
        public string $title,
        public string $description = '',
        public ?string $link = null,
        public array $channels = ['database'],
        public array $extra = [],
    ) {}

    /** @return array<int,string> */
    public function via(object $notifiable): array
    {
        // Never try to email a notifiable with no address.
        if (in_array('mail', $this->channels, true) && empty($notifiable->email)) {
            return array_values(array_diff($this->channels, ['mail']));
        }

        return $this->channels;
    }

    public function toMail(object $notifiable): MailMessage
    {
        $name = trim((string) ($notifiable->name ?? ''));

        $mail = (new MailMessage)
            ->subject($this->title)
            // Neutral greeting: `users` has no gender column, so «عزيزي» would be
            // wrong for half the recipients.
            ->greeting($name !== '' ? 'السلام عليكم '.$name : 'السلام عليكم')
            ->line($this->description !== '' ? $this->description : $this->title);

        if ($this->link) {
            // `link` is stored as an SPA-relative path (e.g. /journey) for the in-app
            // bell; email needs an absolute URL, so resolve it against the frontend.
            $url = str_starts_with($this->link, '/')
                ? rtrim((string) config('app.frontend_url'), '/').$this->link
                : $this->link;

            $mail->action('الانتقال إلى المنصة', $url);
        }

        return $mail
            ->line('هذه رسالة آلية من منصة رحلة المعرفة بمهارات المستقبل، ولا حاجة للردّ عليها.')
            ->salutation('مع تحيات فريق رحلة المعرفة بمهارات المستقبل');
    }

    /** @return array<string,mixed> */
    public function toArray(object $notifiable): array
    {
        return array_merge([
            'type'        => $this->type,
            'title'       => $this->title,
            'description' => $this->description,
            'link'        => $this->link,
        ], $this->extra);
    }
}
