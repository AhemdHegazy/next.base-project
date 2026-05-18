<?php

declare(strict_types=1);

use App\Domain\Passports\Actions\IssuePassport;
use App\Domain\Passports\Events\PassportIssued;
use App\Domain\Passports\Exceptions\PassportNotReadyException;
use App\Models\Enrollment;
use App\Models\User;
use Illuminate\Support\Facades\Event;

/**
 * Sample Pest test. See docs/05_phase3_backend_api.md §13 for the full strategy.
 * Coverage targets: every Action, every Policy, every helper.
 */

beforeEach(function () {
    Event::fake([PassportIssued::class]);
});

it('refuses to issue a passport when the enrollment is not ready', function () {
    $enrollment = Enrollment::factory()->notReady()->create();
    $issuer = User::factory()->superAdmin()->create();

    expect(fn() => app(IssuePassport::class)->execute($enrollment, $issuer))
        ->toThrow(PassportNotReadyException::class);
});

it('issues a passport when the enrollment is ready and dispatches the event', function () {
    $enrollment = Enrollment::factory()->readyForPassport()->create();
    $issuer = User::factory()->superAdmin()->create();

    $passport = app(IssuePassport::class)->execute($enrollment, $issuer);

    expect($passport->enrollment_id)->toBe($enrollment->id);
    expect($passport->signature)->not->toBeEmpty();
    expect($passport->public_slug)->toMatch('/^[a-z0-9-]{8,}$/');

    Event::assertDispatched(PassportIssued::class, fn ($e) => $e->passport->id === $passport->id);
});

it('enforces one passport per enrollment', function () {
    $enrollment = Enrollment::factory()->readyForPassport()->create();
    $issuer = User::factory()->superAdmin()->create();

    app(IssuePassport::class)->execute($enrollment, $issuer);

    expect(fn() => app(IssuePassport::class)->execute($enrollment, $issuer))
        ->toThrow(\Illuminate\Database\QueryException::class); // unique constraint
});

it('writes an audit event on issuance', function () {
    $enrollment = Enrollment::factory()->readyForPassport()->create();
    $issuer = User::factory()->superAdmin()->create();

    app(IssuePassport::class)->execute($enrollment, $issuer);

    $this->assertDatabaseHas('audit_events', [
        'actor_user_id' => $issuer->id,
        'action'        => 'passport.issued',
        'subject_type'  => 'App\\Models\\Passport',
    ]);
});
