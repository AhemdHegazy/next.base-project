<?php

namespace App\Policies;

use App\Models\ProjectAttachmentDeletionRequest;
use App\Models\User;

/**
 * Authorization for attachment deletion requests.
 *
 * All actions are admin-only. The route group is already gated by `role:admin`
 * so this policy is defense-in-depth.
 *
 *               | viewAny | view | approve | reject
 *  -------------|---------|------|---------|-------
 *  admin        | ✅      | ✅   | ✅      | ✅
 *  manager      | ❌      | ❌   | ❌      | ❌
 *  accountant   | ❌      | ❌   | ❌      | ❌
 *  user (eng.)  | ❌      | ❌   | ❌      | ❌
 */
class ProjectAttachmentDeletionRequestPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isAdmin();
    }

    public function view(User $user, ProjectAttachmentDeletionRequest $request): bool
    {
        return $user->isAdmin();
    }

    public function approve(User $user, ProjectAttachmentDeletionRequest $request): bool
    {
        return $user->isAdmin();
    }

    public function reject(User $user, ProjectAttachmentDeletionRequest $request): bool
    {
        return $user->isAdmin();
    }
}
