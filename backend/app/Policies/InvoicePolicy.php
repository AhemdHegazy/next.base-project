<?php

namespace App\Policies;

use App\Models\Invoice;
use App\Models\Project;
use App\Models\User;

/**
 * Authorization for project invoices.
 *
 *               | viewAny / view | create / update | delete | mark* / email
 *  -------------|----------------|-----------------|--------|--------------
 *  admin        | ✅             | ✅              | ✅      | ✅
 *  accountant   | ✅ if assigned | ✅ if assigned  | ❌      | ✅ if assigned
 *  manager      | ❌             | ❌              | ❌      | ❌
 *  user         | ❌             | ❌              | ❌      | ❌
 */
class InvoicePolicy
{
    public function viewAny(User $user, Project $project): bool
    {
        return $this->canView($user, $project);
    }

    public function view(User $user, Invoice $invoice): bool
    {
        return $this->canView($user, $invoice->project ?? null);
    }

    public function create(User $user, Project $project): bool
    {
        return $this->canManage($user, $project);
    }

    public function update(User $user, Invoice $invoice): bool
    {
        return $this->canManage($user, $invoice->project ?? null);
    }

    public function delete(User $user, Invoice $invoice): bool
    {
        return $user->isAdmin();
    }

    public function email(User $user, Invoice $invoice): bool
    {
        return $this->canManage($user, $invoice->project ?? null);
    }

    public function transitionStatus(User $user, Invoice $invoice): bool
    {
        return $this->canManage($user, $invoice->project ?? null);
    }

    private function canView(User $user, ?Project $project): bool
    {
        if ($user->isAdmin()) {
            return true;
        }

        if ($user->isAccountant() && $project !== null) {
            return $project->hasAccountantUser($user->id);
        }

        return false;
    }

    private function canManage(User $user, ?Project $project): bool
    {
        if ($user->isAdmin()) {
            return true;
        }

        if ($user->isAccountant() && $project !== null) {
            return $project->hasAccountantUser($user->id);
        }

        return false;
    }
}
