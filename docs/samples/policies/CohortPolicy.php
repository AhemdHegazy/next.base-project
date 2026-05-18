<?php

declare(strict_types=1);

namespace App\Policies;

use App\Models\Cohort;
use App\Models\User;

class CohortPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isSuperAdmin()
            || $user->isProgramOwner()
            || $user->hasAnyRole(['coordinator', 'principal', 'facilitator', 'ambassador', 'student']);
    }

    public function view(User $user, Cohort $cohort): bool
    {
        return $user->isSuperAdmin()
            || $user->isProgramOwner()
            || $user->isCoordinatorOf($cohort->education_department_id)
            || $user->isPrincipalIn($cohort->id)
            || $user->isFacilitatorOf($cohort->id)
            || $user->isAmbassadorOf($cohort->id)
            || $user->isEnrolledIn($cohort->id);
    }

    public function create(User $user): bool
    {
        return $user->isSuperAdmin() || $user->isProgramOwner();
    }

    public function update(User $user, Cohort $cohort): bool
    {
        if ($user->isSuperAdmin() || $user->isProgramOwner()) {
            return true;
        }
        return $user->isCoordinatorOf($cohort->education_department_id)
            && $cohort->status !== 'archived';
    }

    public function transition(User $user, Cohort $cohort): bool
    {
        return $this->update($user, $cohort);
    }

    public function importRoster(User $user, Cohort $cohort): bool
    {
        return $user->isSuperAdmin()
            || $user->isCoordinatorOf($cohort->education_department_id);
    }

    public function delete(User $user, Cohort $cohort): bool
    {
        return $user->isSuperAdmin() && $cohort->status === 'draft';
    }
}
