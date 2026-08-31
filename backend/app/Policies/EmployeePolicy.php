<?php

namespace App\Policies;

use App\Enums\AccessPermission;
use App\Models\Employee;
use App\Models\User;
use App\Services\AccessService;
use App\Services\AccountantScopeService;
use App\Services\ManagerScopeService;

/**
 * Rigid ERP role matrix for the Employee model.
 *
 *               | viewAny | view (scoped) | update / toggleStatus (scoped) | create / delete / restore / createAccount
 *  -------------|---------|----------------|----------------------------------|--------------------------------------------
 *  admin        | ✅      | ✅ (any)      | ✅ (any)                         | ✅ (any)
 *  manager      | ✅      | ✅ if in reach | ✅ if in reach                   | ❌
 *  user (eng.)  | ❌      | self only     | ❌                               | ❌
 *
 * Manager admin-equivalence has been revoked here: `viewAny()`/`view()`/
 * `update()`/`toggleStatus()` key off `hasExactRole('admin')` for the admin
 * branch, with an explicit `isManager()` branch scoped by
 * `ManagerScopeService` (reach = engineers on projects the manager LEADS,
 * plus themselves) via the shared `inReach()` helper. `view()`'s manager
 * branch was already written this way — it was simply dormant, since
 * `isAdmin()` (true for managers under the now-revoked grant) always
 * short-circuited above it.
 *
 * `update()`/`toggleStatus()` were originally shipped literal-admin-only
 * with no manager branch (unlike Project/Task, no pre-written `isManager()`
 * branch existed to activate) — that call was **overturned by the plan
 * owner** on review: a manager who leads a project may maintain the
 * engineers staffed on it, so both abilities now use the same `inReach()`
 * check as `view()`.
 *
 * `create()`/`delete()`/`restore()`/`createAccount()` stay
 * `hasExactRole('admin')` with **no** manager branch — this part of the
 * original call stands. `create()`/`delete()` have no "reach" to scope
 * against (a brand-new or removed employee has no project association).
 * `createAccount` alone can hand a colleague an admin login (`role` accepts
 * `admin`), a privilege-escalation risk if opened to managers. The
 * already-shipped frontend agrees for all four: every one of their entry
 * points (`EmployeesList`'s "New Employee" link, `EmployeeDetail`'s
 * Archive/create-login menu items, the Salary tab) is gated by a **literal**
 * `user?.role === 'admin'` check, never the admin-equivalent one —
 * `EmployeeDetail.tsx` even carries the comment "Salary is admin-only
 * (BUG-002) — never shown to managers or engineers." The route-level
 * `allowedRoles={['admin','manager']}` on `/admin/employees/new` only lets a
 * manager land on the page; no UI ever links them to actually submit it.
 * `restore()` additionally has no route at all (`Route::apiResource` omits
 * it — Employee has no restore endpoint), mirroring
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
        private readonly AccountantScopeService $accountantScope,
        private readonly AccessService $access,
    ) {
    }

    public function viewAny(User $user): bool
    {
        if ($user->isManager()) {
            return true;
        }

        return $this->access->can($user, AccessPermission::EmployeesView);
    }

    public function view(User $user, Employee $employee): bool
    {
        // Own record is always visible (profile /employees/me).
        if ($employee->user_id === $user->id) {
            return true;
        }

        if ($this->access->can($user, AccessPermission::EmployeesView) && $user->isAdmin()) {
            return true;
        }

        if ($user->isUser()) {
            return false;
        }

        if ($user->isManager()) {
            return $this->inManagerReach($user, $employee);
        }

        if ($user->isAccountant() && $this->access->can($user, AccessPermission::EmployeesView)) {
            return $this->inAccountantReach($user, $employee);
        }

        return false;
    }

    public function create(User $user): bool
    {
        return $user->hasExactRole('admin')
            && $this->access->can($user, AccessPermission::EmployeesView);
    }

    public function update(User $user, Employee $employee): bool
    {
        if ($user->hasExactRole('admin') && $this->access->can($user, AccessPermission::EmployeesView)) {
            return true;
        }

        return $user->isManager() && $this->inManagerReach($user, $employee);
    }

    public function delete(User $user, Employee $employee): bool
    {
        return $user->hasExactRole('admin')
            && $this->access->can($user, AccessPermission::EmployeesView);
    }

    public function restore(User $user, Employee $employee): bool
    {
        return $user->hasExactRole('admin')
            && $this->access->can($user, AccessPermission::EmployeesView);
    }

    public function toggleStatus(User $user, Employee $employee): bool
    {
        if ($user->hasExactRole('admin') && $this->access->can($user, AccessPermission::EmployeesView)) {
            return true;
        }

        return $user->isManager() && $this->inManagerReach($user, $employee);
    }

    public function createAccount(User $user, Employee $employee): bool
    {
        return $user->hasExactRole('admin')
            && $this->access->can($user, AccessPermission::EmployeesView);
    }

    private function inManagerReach(User $user, Employee $employee): bool
    {
        return in_array(
            $employee->id,
            $this->managerScope->scopedEmployeeIds($user),
            true,
        );
    }

    private function inAccountantReach(User $user, Employee $employee): bool
    {
        return in_array(
            $employee->id,
            $this->accountantScope->scopedEmployeeIds($user),
            true,
        );
    }
}
