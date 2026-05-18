<?php

declare(strict_types=1);

namespace App\Domain\Passports\Actions;

use App\Domain\Audit\Audit;
use App\Domain\Passports\Contracts\PassportSigner;
use App\Domain\Passports\Events\PassportIssued;
use App\Domain\Passports\Exceptions\PassportNotReadyException;
use App\Domain\Passports\PassportPayload;
use App\Domain\Passports\PublicSlug;
use App\Models\Enrollment;
use App\Models\Passport;
use App\Models\User;
use Illuminate\Contracts\Events\Dispatcher;
use Illuminate\Support\Facades\DB;

final class IssuePassport
{
    public function __construct(
        private PassportSigner $signer,
        private Dispatcher $events,
        private Audit $audit,
    ) {}

    public function execute(Enrollment $enrollment, User $issuer): Passport
    {
        if (! $enrollment->isReadyForPassport()) {
            throw new PassportNotReadyException('passports.not_ready');
        }

        return DB::transaction(function () use ($enrollment, $issuer) {
            $payload = PassportPayload::fromEnrollment($enrollment);
            $signed  = $this->signer->sign($payload);

            $passport = Passport::create([
                'enrollment_id' => $enrollment->id,
                'issued_at'     => now(),
                'issued_by'     => $issuer->id,
                'public_slug'   => PublicSlug::generate(),
                'signature'     => $signed->token,
                'metadata'      => $payload->toArray(),
            ]);

            $this->audit->record(
                actor:    $issuer,
                action:   'passport.issued',
                subject:  $passport,
                after:    $passport->toArray(),
            );

            $this->events->dispatch(new PassportIssued($passport));

            return $passport;
        });
    }
}
