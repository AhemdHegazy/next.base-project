<?php

namespace App\Exceptions;

use DomainException;

/**
 * Domain-rule violation inside the leave workflow. Extends the plain
 * DomainException the other services throw, but carries a stable
 * machine-readable code so controllers can emit the standard error
 * envelope ({code, message}) without a per-call-site mapping table.
 */
class LeaveWorkflowException extends DomainException
{
    public function __construct(
        public readonly string $errorCode,
        string $message,
    ) {
        parent::__construct($message);
    }

    public static function insufficientBalance(string $message): self
    {
        return new self('INSUFFICIENT_BALANCE', $message);
    }

    public static function overlapping(): self
    {
        return new self('OVERLAPPING_REQUEST', 'The employee already has an active leave request overlapping this date range.');
    }

    public static function invalidState(string $message): self
    {
        return new self('INVALID_STATE', $message);
    }
}
