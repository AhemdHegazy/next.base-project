<?php

namespace App\Services;

use App\Enums\AccessPermission;
use App\Models\AccessGrant;
use App\Models\User;
use DomainException;
use InvalidArgumentException;

/**
 * Per-user module grants (Settings → Access).
 *
 * The primary admin always holds every catalog key and never needs rows
 * in `access_grants`. Everyone else must be listed explicitly. Role is
 * still the eligibility floor — a grant for an ineligible role is rejected.
 *
 * Scoping (ManagerScopeService / AccountantScopeService) is applied
 * *after* this check, never instead of it.
 */
class AccessService
{
    /**
     * Per-request memo: user id + permission value → bool.
     *
     * @var array<string, bool>
     */
    private array $canMemo = [];

    /**
     * Per-request memo: user id → permission values.
     *
     * @var array<string, list<string>>
     */
    private array $permissionsMemo = [];

    public function can(User $user, AccessPermission $permission): bool
    {
        $memoKey = $user->id.'|'.$permission->value;
        if (array_key_exists($memoKey, $this->canMemo)) {
            return $this->canMemo[$memoKey];
        }

        $allowed = $this->resolveCan($user, $permission);
        $this->canMemo[$memoKey] = $allowed;

        return $allowed;
    }

    public function canSeeCompensation(User $user): bool
    {
        return $this->can($user, AccessPermission::PayrollView)
            || $this->can($user, AccessPermission::EmployeesViewSalary);
    }

    /**
     * Project labour actual-cost figures (Actual cost card, Actual Price
     * tile, and cost-vs-estimate lists). Engineers and managers never
     * see them. Admins always do. Accountants need projects.view_actual_cost.
     */
    public function canSeeProjectActualCost(User $user): bool
    {
        if ($user->isUser() || $user->isManager()) {
            return false;
        }

        if ($user->isAccountant()) {
            return $this->can($user, AccessPermission::ProjectsViewActualCost);
        }

        return $user->isAdmin();
    }

    /**
     * Catalog keys this user currently holds (primary admin → every
     * key their role is eligible for).
     *
     * @return list<string>
     */
    public function permissionsFor(User $user): array
    {
        if (array_key_exists($user->id, $this->permissionsMemo)) {
            return $this->permissionsMemo[$user->id];
        }

        if ($user->is_primary && $user->isAdmin()) {
            $values = array_map(
                fn (AccessPermission $p) => $p->value,
                AccessPermission::forRole('admin'),
            );
            $this->permissionsMemo[$user->id] = $values;

            return $values;
        }

        $roleKeys = array_map(
            fn (AccessPermission $p) => $p->value,
            AccessPermission::forRole((string) $user->role),
        );

        if ($roleKeys === []) {
            $this->permissionsMemo[$user->id] = [];

            return [];
        }

        $values = AccessGrant::query()
            ->where('user_id', $user->id)
            ->whereIn('permission', $roleKeys)
            ->pluck('permission')
            ->map(fn (AccessPermission|string $p) => $p instanceof AccessPermission ? $p->value : $p)
            ->unique()
            ->values()
            ->all();

        $this->permissionsMemo[$user->id] = $values;

        return $values;
    }

    /**
     * Replace the grant list for one permission. Primary admin is never
     * stored (always implied). Ineligible roles are rejected.
     *
     * @param  list<string>  $userIds
     */
    public function sync(AccessPermission $permission, array $userIds): void
    {
        $uniqueIds = array_values(array_unique($userIds));

        $users = User::query()
            ->whereIn('id', $uniqueIds)
            ->get()
            ->keyBy('id');

        foreach ($uniqueIds as $id) {
            $target = $users->get($id);
            if (! $target) {
                throw new InvalidArgumentException("User {$id} was not found.");
            }
            if ($target->is_primary) {
                continue;
            }
            if (! $permission->isEligible((string) $target->role)) {
                throw new DomainException(
                    "User {$target->email} has role '{$target->role}', which cannot receive {$permission->value}.",
                );
            }
        }

        $keepIds = $users
            ->filter(fn (User $u) => ! $u->is_primary && $permission->isEligible((string) $u->role))
            ->keys()
            ->all();

        AccessGrant::query()
            ->where('permission', $permission->value)
            ->whereNotIn('user_id', $keepIds === [] ? [''] : $keepIds)
            ->delete();

        foreach ($keepIds as $id) {
            AccessGrant::query()->firstOrCreate([
                'user_id' => $id,
                'permission' => $permission->value,
            ]);
        }

        $this->canMemo = [];
        $this->permissionsMemo = [];
    }

    /**
     * Grant one or more keys to a user. Used by tests and seeders.
     * Primary admin is a no-op (already holds everything).
     */
    public function grant(User $user, AccessPermission ...$permissions): void
    {
        if ($user->is_primary) {
            return;
        }

        foreach ($permissions as $permission) {
            if (! $permission->isEligible((string) $user->role)) {
                throw new DomainException(
                    "Role '{$user->role}' cannot receive {$permission->value}.",
                );
            }

            AccessGrant::query()->firstOrCreate([
                'user_id' => $user->id,
                'permission' => $permission->value,
            ]);
        }

        $this->forget($user);
    }

    /**
     * @return array{
     *     permissions: list<array{key: string, group: string, label: string, description: string, eligible_roles: list<string>, user_ids: list<string>}>,
     *     users: list<array{id: string, name: string, email: string, role: string, is_primary: bool}>
     * }
     */
    public function catalog(): array
    {
        $eligibleRoles = collect(AccessPermission::cases())
            ->flatMap(fn (AccessPermission $p) => $p->eligibleRoles())
            ->unique()
            ->values()
            ->all();

        $users = User::query()
            ->whereIn('role', $eligibleRoles)
            ->whereNull('suspended_at')
            ->orderByRaw("CASE WHEN is_primary = 1 THEN 0 ELSE 1 END")
            ->orderBy('name')
            ->get(['id', 'name', 'email', 'role', 'is_primary']);

        $grantsByPermission = AccessGrant::query()
            ->get(['user_id', 'permission'])
            ->groupBy(fn (AccessGrant $g) => $g->permission instanceof AccessPermission
                ? $g->permission->value
                : (string) $g->permission);

        $primaryIds = $users->where('is_primary', true)->pluck('id')->all();

        $permissions = [];
        foreach (AccessPermission::cases() as $permission) {
            $granted = $grantsByPermission->get($permission->value, collect())
                ->pluck('user_id')
                ->all();

            $userIds = array_values(array_unique(array_merge($primaryIds, $granted)));

            $permissions[] = [
                'key' => $permission->value,
                'group' => $permission->group(),
                'label' => $permission->label(),
                'description' => $permission->description(),
                'eligible_roles' => $permission->eligibleRoles(),
                'user_ids' => $userIds,
            ];
        }

        return [
            'permissions' => $permissions,
            'users' => $users->map(fn (User $u) => [
                'id' => $u->id,
                'name' => $u->name,
                'email' => $u->email,
                'role' => $u->role,
                'is_primary' => (bool) $u->is_primary,
            ])->values()->all(),
        ];
    }

    private function resolveCan(User $user, AccessPermission $permission): bool
    {
        if (! $permission->isEligible((string) $user->role)) {
            return false;
        }

        if ($user->is_primary && $user->isAdmin()) {
            return true;
        }

        return AccessGrant::query()
            ->where('user_id', $user->id)
            ->where('permission', $permission->value)
            ->exists();
    }

    private function forget(User $user): void
    {
        unset($this->permissionsMemo[$user->id]);
        foreach (array_keys($this->canMemo) as $key) {
            if (str_starts_with($key, $user->id.'|')) {
                unset($this->canMemo[$key]);
            }
        }
    }
}
