<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Str;
use Tymon\JWTAuth\Contracts\JWTSubject;

class User extends Authenticatable implements JWTSubject
{
    use HasFactory, Notifiable, SoftDeletes;

    /**
     * Boot the model.
     */
    protected static function boot()
    {
        parent::boot();

        static::creating(function ($user) {
            if (empty($user->id)) {
                $user->id = (string) Str::uuid();
            }
        });

        // The first admin in an empty database (fresh migrate, tests)
        // becomes primary so they can open Settings → Access. Production
        // migrate already stamps the oldest existing admin.
        static::created(function (User $user): void {
            if ($user->role !== 'admin' || $user->is_primary) {
                return;
            }

            $already = static::query()
                ->where('is_primary', true)
                ->where('id', '!=', $user->id)
                ->exists();

            if (! $already) {
                $user->forceFill(['is_primary' => true])->saveQuietly();
            }
        });
    }

    /**
     * The attributes that are mass assignable.
     *
     * @var array<int, string>
     *
     * Valid roles for the Rigid ERP: 'admin' | 'manager' | 'user' | 'accountant'.
     * The legacy 'provider' role is migrated to 'user' in
     * 2026_04_11_120000_update_users_role_enum_for_erp.
     * 'accountant' was added in 2026_04_30_090000_add_accountant_role_to_users_table.
     */
    protected $fillable = [
        'name',
        'email',
        'password',
        'role',
        'phone',
        'phone_verified_at',
        'avatar_url',
        'suspended_at',
        'otp_code',
        'otp_expires_at',
        'otp_verified_at',
    ];

    /**
     * Indicates if the IDs are auto-incrementing.
     *
     * @var bool
     */
    public $incrementing = false;

    /**
     * The "type" of the primary key ID.
     *
     * @var string
     */
    protected $keyType = 'string';

    /**
     * The attributes that should be hidden for serialization.
     *
     * @var array<int, string>
     */
    protected $hidden = [
        'password',
        'remember_token',
        // Soft-delete-aware unique index helper (generated column).
        'email_for_unique',
        // At-most-one-primary unique index helper (generated column).
        'primary_slot',
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
        protected function casts(): array
        {
            return [
                'email_verified_at' => 'datetime',
                'phone_verified_at' => 'datetime',
                'password' => 'hashed',
                'deleted_at' => 'datetime',
                'suspended_at' => 'datetime',
                'otp_expires_at' => 'datetime',
                'otp_verified_at' => 'datetime',
                'is_primary' => 'boolean',
            ];
        }

    /**
     * Set the phone attribute - store as-is (validation handles format)
     *
     * @param string|null $value
     * @return void
     */
    public function setPhoneAttribute(?string $value): void
    {
        $this->attributes['phone'] = $value ?: null;
        }


    /**
     * Get the identifier that will be stored in the subject claim of the JWT.
     *
     * @return mixed
     */
    public function getJWTIdentifier()
    {
        return $this->getKey();
    }

    /**
     * Return a key value array, containing any custom claims to be added to the JWT.
     *
     * @return array
     */
    public function getJWTCustomClaims()
    {
        return [
            'role' => $this->role,
        ];
    }

    /**
     * Check if user has a specific role.
     *
     * Literal: a manager does NOT satisfy an `admin` check. Manager access
     * is granted explicitly and scoped through ManagerScopeService — see
     * the role table in CLAUDE.md.
     */
    public function hasRole(string $role): bool
    {
        return $this->role === $role;
    }

    /**
     * Strict role check with no admin-equivalence.
     *
     * Only for the handful of places where behaviour is driven by the
     * literal stored role instead of the privilege level. Now identical to
     * {@see hasRole()} — the admin-equivalence grant that used to make them
     * diverge has been revoked. Kept as a separate method because it still
     * documents intent at its ~30 call sites.
     */
    public function hasExactRole(string $role): bool
    {
        return $this->role === $role;
    }

    /**
     * Check if user is an admin.
     *
     * Literal — false for managers. See {@see hasRole()}.
     */
    public function isAdmin(): bool
    {
        return $this->hasRole('admin');
    }

    /**
     * Check if user is a manager (project lead with approval rights).
     */
    public function isManager(): bool
    {
        return $this->hasRole('manager');
    }

    /**
     * Check if user is a regular user (engineer in Rigid ERP terms).
     */
    public function isUser(): bool
    {
        return $this->hasRole('user');
    }

    /**
     * Check if user is an accountant (finance role — sees assigned projects'
     * money + hours, manages payments + receipts, no Employee record).
     */
    public function isAccountant(): bool
    {
        return $this->hasRole('accountant');
    }

    /**
     * The associated employee record (if HR has provisioned one).
     * Declared even before Phase 1 ships so route bindings can resolve it.
     */
    public function employee()
    {
        return $this->hasOne(Employee::class);
    }

    public function accessGrants()
    {
        return $this->hasMany(AccessGrant::class);
    }

    public function isPrimary(): bool
    {
        return (bool) $this->is_primary && $this->isAdmin();
    }

    /**
     * Check if user has any of the given roles.
     *
     * Delegates to hasRole(), which is literal — a `role:admin` group no
     * longer admits a manager; route groups that should include managers
     * must say `role:admin,manager` explicitly.
     *
     * @param array $roles
     * @return bool
     */
    public function hasAnyRole(array $roles): bool
    {
        foreach ($roles as $role) {
            if ($this->hasRole($role)) {
                return true;
            }
        }

        return false;
    }

    /**
     * Check if user is suspended.
     *
     * @return bool
     */
    public function isSuspended(): bool
    {
        return $this->suspended_at !== null;
    }
}
