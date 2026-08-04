<?php

namespace App\Exceptions;

use Illuminate\Http\JsonResponse;
use RuntimeException;

/**
 * The single owner of every "this invite link cannot be used" outcome.
 *
 * Both the public resolve endpoint and the student registration endpoint refuse for
 * the same three reasons with the same copy; keeping the strings here is what stops
 * the two endpoints telling a student two different things.
 *
 * Self-rendering, so callers just throw. Inside a transaction that also rolls the
 * write back rather than leaving a student with no teacher.
 */
class InviteUnavailable extends RuntimeException
{
    private function __construct(
        string $message,
        public readonly string $errorCode,
        public readonly int $status
    ) {
        parent::__construct($message);
    }

    public static function notFound(): self
    {
        return new self(
            'رابط غير صالح. تأكد من نسخ الرابط كاملاً أو اطلب رابطاً جديداً من الميسر.',
            'INVITE_NOT_FOUND',
            404
        );
    }

    public static function inactive(): self
    {
        return new self(
            'هذا الرابط غير مفعّل حالياً. يرجى التواصل مع الميسر.',
            'INVITE_INACTIVE',
            403
        );
    }

    public static function full(): self
    {
        return new self(
            'اكتمل العدد لدى هذا الميسر. يرجى التواصل معه.',
            'INVITE_FULL',
            409
        );
    }

    /** Matches the {success, error:{message, code}} shape of ApiResponse::errorResponse(). */
    public function render(): JsonResponse
    {
        return response()->json([
            'success' => false,
            'error'   => [
                'message' => $this->getMessage(),
                'code'    => $this->errorCode,
            ],
        ], $this->status);
    }
}
