<?php

namespace App\Domain\Docs;

use App\Models\User;

/**
 * Maps a viewer to the audience whose documents they may read.
 *
 * The product speaks Arabic role names — طالب / ميسّر / منسّق — which map onto
 * the four existing `users.role` values. There is no new role here.
 */
class DocAudience
{
    public const PUBLIC = 'public';

    public const STUDENTS = 'students';

    public const TEACHERS = 'teachers';

    public const MANAGERS = 'managers';

    /** Admins read everything, so the admin preview matches what each role sees. */
    public const ADMIN = 'admin';

    public const ALL = [
        self::PUBLIC,
        self::STUDENTS,
        self::TEACHERS,
        self::MANAGERS,
        self::ADMIN,
    ];

    /** The `docs` column each audience is gated on. `admin` has none — it sees all. */
    public const COLUMNS = [
        self::PUBLIC => 'visible_to_public',
        self::STUDENTS => 'visible_to_students',
        self::TEACHERS => 'visible_to_teachers',
        self::MANAGERS => 'visible_to_managers',
    ];

    public static function forUser(?User $user): string
    {
        return match ($user?->role) {
            'admin' => self::ADMIN,
            'manager' => self::MANAGERS,
            'teacher' => self::TEACHERS,
            'student' => self::STUDENTS,
            default => self::PUBLIC,
        };
    }

    public static function column(string $audience): ?string
    {
        return self::COLUMNS[$audience] ?? null;
    }
}
