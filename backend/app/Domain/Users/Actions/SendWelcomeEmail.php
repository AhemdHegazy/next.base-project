<?php

namespace App\Domain\Users\Actions;

use App\Mail\WelcomeAccountMail;
use App\Models\User;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;

class SendWelcomeEmail
{
    /**
     * Best-effort welcome email. Never throws — account creation and the
     * bulk loop must survive a mail outage (see Constraint 1).
     *
     * Sends inline: WelcomeAccountMail is not ShouldQueue, so ->send() is
     * synchronous regardless of QUEUE_CONNECTION.
     */
    public function execute(User $user, ?string $plainPassword = null): bool
    {
        // Defensive only — users.email is NOT NULL at the schema level.
        if (empty($user->email)) {
            return false;
        }

        try {
            Mail::to($user->email)->send(new WelcomeAccountMail($user, $plainPassword));

            return true;
        } catch (\Throwable $e) {
            Log::warning('Welcome email failed', ['user' => $user->id, 'e' => $e->getMessage()]);

            return false;
        }
    }
}
