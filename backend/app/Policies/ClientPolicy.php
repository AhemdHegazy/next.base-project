<?php

namespace App\Policies;

use App\Models\Client;
use App\Models\User;

/**
 * Phase 1 role matrix for the Client model.
 *
 *               | viewAny | view | create | update | delete
 *  -------------|---------|------|--------|--------|-------
 *  admin        | ✅      | ✅   | ✅     | ✅     | ✅
 *  manager      | ✅      | ✅   | ❌     | ❌     | ❌
 *  user (eng.)  | ✅      | ✅   | ❌     | ❌     | ❌
 *
 * Everyone can read the client list — the Phase 2 timesheet grid and
 * Phase 6 project pages show the client next to each project, and
 * engineers filter their assigned projects by client. Only admins
 * mutate.
 */
class ClientPolicy
{
    public function viewAny(User $user): bool
    {
        return true;
    }

    public function view(User $user, Client $client): bool
    {
        return true;
    }

    public function create(User $user): bool
    {
        return $user->isAdmin();
    }

    public function update(User $user, Client $client): bool
    {
        return $user->isAdmin();
    }

    public function delete(User $user, Client $client): bool
    {
        return $user->isAdmin();
    }

    public function restore(User $user, Client $client): bool
    {
        return $user->isAdmin();
    }
}
