<?php

namespace App\Exceptions;

use Exception;

/**
 * Exception thrown when a version conflict is detected during optimistic locking.
 */
class VersionConflictException extends Exception
{
    protected int $currentVersion;

    public function __construct(string $message, int $currentVersion, int $code = 0, ?\Throwable $previous = null)
    {
        parent::__construct($message, $code, $previous);
        $this->currentVersion = $currentVersion;
    }

    /**
     * Get the current version of the resource.
     */
    public function getCurrentVersion(): int
    {
        return $this->currentVersion;
    }
}

