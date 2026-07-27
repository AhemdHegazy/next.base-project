<?php

namespace App\Policies;

use App\Models\PublicHoliday;
use App\Models\User;

/**
 * Public holidays: every authenticated role reads (calendars and the
 * duration preview need them); only admins mutate.
 */
class PublicHolidayPolicy
{
    public function viewAny(User $user): bool
    {
        return true;
    }

    public function view(User $user, PublicHoliday $publicHoliday): bool
    {
        return true;
    }

    public function create(User $user): bool
    {
        return $user->isAdmin();
    }

    public function update(User $user, PublicHoliday $publicHoliday): bool
    {
        return $user->isAdmin();
    }

    public function delete(User $user, PublicHoliday $publicHoliday): bool
    {
        return $user->isAdmin();
    }
}
