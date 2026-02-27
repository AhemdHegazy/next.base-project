<?php

namespace App\Services\Migration;

use Exception;

/**
 * Exception thrown when data mapping fails.
 * 
 * Used for fail-fast validation during migration.
 */
class MappingException extends Exception
{
    /**
     * Create a new mapping exception.
     * 
     * @param string $message Error message
     * @param int $code Error code
     * @param Exception|null $previous Previous exception
     */
    public function __construct(string $message = "", int $code = 0, ?Exception $previous = null)
    {
        parent::__construct($message, $code, $previous);
    }
}

