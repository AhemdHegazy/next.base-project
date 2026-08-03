<?php

namespace App\Policies;

use App\Models\Employee;
use App\Models\User;
use App\Services\ManagerScopeService;

/**
 * RegD ERP role matrix for the Employee model.
 *
 *               | viewAny | view (scoped) | create / update / delete / restore / toggleStatus / createAccount
 *  -------------|---------|----------------|---------------------------------------------------------------------
 *  admin        | ✅      | ✅ (any)      | ✅ (any)
 *  manager      | ✅      | ✅ if in reach | ❌
 *  user (eng.)  | ❌      | self only     | ❌
 *
 * Manager admin-equivalence has been revoked here: `viewAny()`/`view()` key
 * off `hasExactRole('admin')` for the admin branch, with an explicit
 * `isManager()` branch scoped by `ManagerScopeService` (reach = engineers on
 * projects the manager LEADS, plus themselves). `view()`'s manager branch was
 * already written this way — it was simply dormant, since `isAdmin()`
 * (true for managers under the now-revoked grant) always short-circuited
 * above it.
 *
 * Every mutation (`create`/`update`/`delete`/`restore`/`toggleStatus`/
 * `createAccount`) stays `hasExactRole('admin')` with **no** manager branch
 * added — unlike Project/Task, none of these had a pre-written `isManager()`
 * branch to activate, and HR-record mutation is a different kind of ability
 * than "leads this project": `createAccount` alone can hand a colleague an
 * admin login (`role` accepts `admin`), which is a privilege-escalation risk
 * if opened to managers. The already-shipped frontend agrees: every mutation
 * entry point (`EmployeesList`'s "New Employee" link, `EmployeeDetail`'s
 * Edit/Archive/toggle-status/create-login menu, the Salary tab) is gated by
 * a **literal** `user?.role === 'admin'` check, never the admin-equivalent
 * one — `EmployeeDetail.tsx` even carries the comment "Salary is admin-only
 * (BUG-002) — never shown to managers or engineers." The route-level
 * `allowedRoles={['admin','manager']}` on `/admin/employees/new` and
 * `/admin/employees/:id/edit` only lets a manager land on the page (so the
 * read-only Info/Projects/Tasks/Timesheets tabs work); no UI ever links them
 * there. `restore()` additionally has no route at all (`Route::apiResource`
 * omits it — Employee has no restore endpoint), mirroring
 * `ProjectPolicy::restore()`.
 *
 * `viewAny()` keeps its `|| $user->isManager()` — needed since managers
 * aren't literal admins and must still reach the (list-scoped-elsewhere)
 * index endpoint.
 */
class EmployeePolicy
{
    public function __construct(
        private readonly ManagerScopeService $managerScope,
    ) {
    }

    public function viewAny(User $user): bool
    {
        return $user->hasExactRole('admin') || $user->isManager();
    }

    public function view(User $user, Employee $employee): bool
    {
        if ($user->hasExactRole('admin')) {
            return true;
        }

        // Engineers can only see their own profile.
        if ($user->isUser()) {
            return $employee->user_id === $user->id;
        }

        // Managers see exactly the employees in their scope — identical to
        // the list endpoint's scoping, so deep-linking can't bypass it.
        if ($user->isManager()) {
            return in_array(
                $employee->id,
                $this->managerScope->scopedEmployeeIds($user),
                true,
            );
        }

        return false;
    }

    public function create(User $user): bool
    {
        return $user->hasExactRole('admin');
    }

    public function update(User $user, Employee $employee): bool
    {
        return $user->hasExactRole('admin');
    }

    public function delete(User $user, Employee $employee): bool
    {
        return $user->hasExactRole('admin');
    }

    public function restore(User $user, Employee $employee): bool
    {
        return $user->hasExactRole('admin');
    }

    public function toggleStatus(User $user, Employee $employee): bool
    {
        return $user->hasExactRole('admin');
    }

    public function createAccount(User $user, Employee $employee): bool
    {
        return $user->hasExactRole('admin');
    }
}
