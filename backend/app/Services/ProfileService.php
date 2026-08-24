<?php

namespace App\Services;

use App\Models\Employee;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;

/**
 * Self-service profile logic — every authenticated role (admin, manager,
 * user, accountant) edits their OWN account through here.
 *
 * Profile data is split across two tables. Identity / login fields
 * (`name`, `email`, `phone`, `avatar_url`, `password`) live on `users`,
 * which every role has. Richer HR fields (`full_name_en/ar`, `address`,
 * the employee avatar) live on the linked `employees` row — which
 * accountants and not-yet-provisioned users don't have. This service
 * writes whichever tables apply and keeps the overlapping fields in sync.
 */
class ProfileService
{
    /**
     * Relations the UserResource needs so the returned model serialises
     * the same shape as GET /auth/me.
     *
     * @var array<int, string>
     */
    private const WITH = ['employee', 'employee.manager', 'employee.position'];

    /**
     * Update the caller's own profile from a validated, whitelisted set of
     * personal fields. Role / salary / department / status are never in
     * `$data` — the FormRequest strips them — so there's no privilege
     * escalation surface here.
     *
     * @param  array<string, mixed>  $data
     */
    public function updateProfile(User $user, array $data): User
    {
        return DB::transaction(function () use ($user, $data) {
            $employee = $user->employee;

            // ---- users (identity / login) ----
            $userFields = array_intersect_key($data, array_flip(['name', 'email', 'phone']));

            // ---- employees (HR profile) — only when a record exists ----
            if ($employee) {
                $employeeFields = array_intersect_key(
                    $data,
                    array_flip(['full_name_en', 'full_name_ar', 'phone', 'address']),
                );

                if ($employeeFields !== []) {
                    $employee->update($employeeFields);
                }

                // Keep the login / display name aligned with the employee's
                // English name so the app header and directory never drift.
                if (array_key_exists('full_name_en', $data) && $data['full_name_en'] !== null) {
                    $userFields['name'] = $data['full_name_en'];
                }
            }

            if ($userFields !== []) {
                $user->update($userFields);
            }

            return $user->fresh(self::WITH);
        });
    }

    /**
     * Replace the caller's avatar. The uploaded file is stored once on the
     * public disk and referenced from `users.avatar_url` (a fully-resolved
     * URL the React header renders directly) and, when present, the linked
     * employee's `avatar_path` — so the same picture shows everywhere.
     * Previous files are deleted to avoid orphaned uploads.
     */
    public function updateAvatar(User $user, UploadedFile $file): User
    {
        return DB::transaction(function () use ($user, $file) {
            $newPath = $file->store('avatars', 'public');
            $newUrl = Storage::disk('public')->url($newPath);

            $oldPaths = [$this->urlToPath($user->avatar_url)];

            $user->avatar_url = $newUrl;

            if ($employee = $user->employee) {
                $oldPaths[] = $employee->avatar_path;
                $employee->update(['avatar_path' => $newPath]);
            }

            $user->save();

            $this->deleteFiles($oldPaths, keep: $newPath);

            return $user->fresh(self::WITH);
        });
    }

    /**
     * Clear the caller's avatar and delete the underlying file(s).
     */
    public function deleteAvatar(User $user): User
    {
        return DB::transaction(function () use ($user) {
            $oldPaths = [$this->urlToPath($user->avatar_url)];

            $user->avatar_url = null;

            if ($employee = $user->employee) {
                $oldPaths[] = $employee->avatar_path;
                $employee->update(['avatar_path' => null]);
            }

            $user->save();

            $this->deleteFiles($oldPaths);

            return $user->fresh(self::WITH);
        });
    }

    /**
     * Replace one national-ID card image on the caller's linked employee
     * record. Stored on the public disk under `employee-ids/`.
     */
    public function updateIdImage(User $user, UploadedFile $file, string $side): Employee
    {
        $employee = $user->employee;
        abort_if($employee === null, 404, 'Employee record not found.');

        $column = $side === 'front' ? 'id_front_path' : 'id_back_path';

        return DB::transaction(function () use ($employee, $file, $column) {
            $oldPath = $employee->{$column};
            $newPath = $file->store('employee-ids', 'public');

            $employee->update([$column => $newPath]);

            if ($oldPath && $oldPath !== $newPath) {
                Storage::disk('public')->delete($oldPath);
            }

            return $employee->fresh(['user', 'manager', 'position']);
        });
    }

    /**
     * Clear one national-ID card image on the caller's linked employee record.
     */
    public function deleteIdImage(User $user, string $side): Employee
    {
        $employee = $user->employee;
        abort_if($employee === null, 404, 'Employee record not found.');

        $column = $side === 'front' ? 'id_front_path' : 'id_back_path';

        return DB::transaction(function () use ($employee, $column) {
            if ($employee->{$column}) {
                Storage::disk('public')->delete($employee->{$column});
                $employee->update([$column => null]);
            }

            return $employee->fresh(['user', 'manager', 'position']);
        });
    }

    /**
     * Set a new password after verifying the current one. Returns false
     * when the supplied current password doesn't match — the controller
     * turns that into a 422 keyed on `current_password`. The current JWT
     * stays valid on purpose (no forced re-login).
     */
    public function changePassword(User $user, string $currentPassword, string $newPassword): bool
    {
        if (! Hash::check($currentPassword, $user->password)) {
            return false;
        }

        $user->update(['password' => Hash::make($newPassword)]);

        return true;
    }

    /**
     * Best-effort conversion of a stored public avatar URL back to its
     * disk-relative path so the old file can be deleted. Returns null when
     * the URL isn't a `public` disk URL (e.g. an externally hosted avatar).
     */
    private function urlToPath(?string $url): ?string
    {
        if (! $url) {
            return null;
        }

        $marker = '/storage/';
        $pos = strpos($url, $marker);

        return $pos === false ? null : substr($url, $pos + strlen($marker));
    }

    /**
     * Delete a set of public-disk files, skipping nulls and an optional
     * path to keep (the just-uploaded file, which may equal an old one).
     *
     * @param  array<int, string|null>  $paths
     */
    private function deleteFiles(array $paths, ?string $keep = null): void
    {
        foreach (array_unique(array_filter($paths)) as $path) {
            if ($path !== $keep) {
                Storage::disk('public')->delete($path);
            }
        }
    }
}
