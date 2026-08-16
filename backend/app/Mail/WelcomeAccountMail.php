<?php

namespace App\Mail;

use App\Models\User;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Queue\SerializesModels;

class WelcomeAccountMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public User $user,
        public ?string $plainPassword = null,
    ) {}

    public function build()
    {
        // «منسق» (not «مدير») to match the Arabic the admin UI already uses for managers.
        $roleLabel = [
            'student' => 'طالب',
            'teacher' => 'ميسر',
            'manager' => 'منسق',
            'admin'   => 'مشرف',
        ][$this->user->role] ?? 'مستخدم';

        return $this->subject('أهلًا بكم في منصة رحلة المعرفة بمهارات المستقبل')
            ->view('emails.account.welcome', [
                'name'          => $this->user->name,
                'email'         => $this->user->email,
                'roleLabel'     => $roleLabel,
                'plainPassword' => $this->plainPassword,
                'loginUrl'      => rtrim((string) config('app.frontend_url'), '/').'/login',
            ]);
    }
}
