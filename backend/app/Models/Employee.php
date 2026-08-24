<?php

namespace App\Models;

use App\Enums\EmployeeStatus;
use App\Enums\EmploymentType;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Str;

/**
 * @property string $id
 * @property string|null $user_id
 * @property string $employee_code
 * @property string $full_name_en
 * @property string $full_name_ar
 * @property string $department
 * @property string|null $position_id
 * @property string|null $employee_type_id
 * @property EmploymentType $employment_type
 * @property \Carbon\Carbon $hire_date
 * @property \Carbon\Carbon|null $graduation_date
 * @property int $basic_salary           Stored as integer piasters.
 * @property int $hourly_rate_piasters   Stored as integer piasters; 0 means "not set yet".
 * @property string|null $avatar_path     Relative path under the `public` disk, null = use initials fallback.
 * @property string|null $phone
 * @property string|null $address
 * @property string|null $national_id
 * @property EmployeeStatus $status
 * @property string|null $manager_id
 * @property string|null $notes
 * @property Position|null $position
 */
class Employee extends Model
{
    use HasFactory, SoftDeletes;

    public $incrementing = false;

    protected $keyType = 'string';

    protected $hidden = [
        // Soft-delete-aware unique index helpers (generated columns).
        'employee_code_for_unique',
        'national_id_for_unique',
        'user_id_for_unique',
    ];

    protected $fillable = [
        'user_id',
        'employee_code',
        'full_name_en',
        'full_name_ar',
        'department',
        'position_id',
        'employee_type_id',
        'employment_type',
        'hire_date',
        'graduation_date',
        'basic_salary',
        'hourly_rate_piasters',
        'avatar_path',
        'id_front_path',
        'id_back_path',
        'phone',
        'address',
        'national_id',
        'status',
        'manager_id',
        'notes',
    ];

    protected function casts(): array
    {
        return [
            'hire_date' => 'date',
            'graduation_date' => 'date',
            'basic_salary' => 'integer',
            'hourly_rate_piasters' => 'integer',
            'employment_type' => EmploymentType::class,
            'status' => EmployeeStatus::class,
        ];
    }

    /**
     * Auto-assign a UUID on create so HR doesn't have to think about IDs.
     */
    protected static function boot(): void
    {
        parent::boot();

        static::creating(function (Employee $employee): void {
            if (empty($employee->id)) {
                $employee->id = (string) Str::uuid();
            }
        });
    }

    // ---------- Relationships ----------

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function position(): BelongsTo
    {
        return $this->belongsTo(Position::class);
    }

    public function employeeType(): BelongsTo
    {
        return $this->belongsTo(EmployeeType::class);
    }

    public function manager(): BelongsTo
    {
        return $this->belongsTo(self::class, 'manager_id');
    }

    public function directReports(): HasMany
    {
        return $this->hasMany(self::class, 'manager_id');
    }

    /** Phase 2 — projects this employee is assigned to. */
    public function projects(): BelongsToMany
    {
        return $this->belongsToMany(Project::class, 'project_employee')
            ->withPivot('role', 'assigned_at')
            ->withTimestamps();
    }

    /** Projects this employee manages via the project_manager pivot. */
    public function managedProjects(): BelongsToMany
    {
        return $this->belongsToMany(Project::class, 'project_manager')
            ->withTimestamps();
    }

    /** Phase 2 — weekly timesheets owned by this employee. */
    public function timesheets(): HasMany
    {
        return $this->hasMany(Timesheet::class);
    }

    /** Phase 4 — leave requests submitted by this employee. */
    public function leaveRequests(): HasMany
    {
        return $this->hasMany(LeaveRequest::class);
    }

    /** Phase 4 — per-(type, year) leave balance rows. */
    public function leaveBalances(): HasMany
    {
        return $this->hasMany(EmployeeLeaveBalance::class);
    }

    // Attendance / SalarySlip relationships will land in their
    // respective phase modules.

    // ---------- Scopes ----------

    public function scopeActive(Builder $query): Builder
    {
        return $query->where('status', EmployeeStatus::Active->value);
    }

    public function scopeInDepartment(Builder $query, string $department): Builder
    {
        return $query->where('department', $department);
    }

    public function scopeManagedBy(Builder $query, string $managerId): Builder
    {
        return $query->where('manager_id', $managerId);
    }

    public function scopeSearch(Builder $query, ?string $term): Builder
    {
        if (! $term) {
            return $query;
        }

        $like = '%'.$term.'%';

        return $query->where(function (Builder $q) use ($like): void {
            $q->where('employee_code', 'like', $like)
              ->orWhere('full_name_en', 'like', $like)
              ->orWhere('full_name_ar', 'like', $like)
              ->orWhereHas('position', fn (Builder $p) => $p->where('name', 'like', $like));
        });
    }

    // ---------- Accessors ----------

    /**
     * Display name picks the locale-appropriate full name.
     * Falls back to the English name when the requested locale is missing.
     */
    public function getDisplayNameAttribute(): string
    {
        return app()->getLocale() === 'ar' && $this->full_name_ar
            ? $this->full_name_ar
            : $this->full_name_en;
    }

    /** Salary formatted in EGP for read-only displays. Always cast back to integer for math. */
    public function getBasicSalaryEgpAttribute(): float
    {
        return $this->basic_salary / 100;
    }

    /** Stored hourly rate in EGP for read-only displays. Mirrors `basic_salary_egp`. */
    public function getHourlyRateEgpAttribute(): float
    {
        return $this->hourly_rate_piasters / 100;
    }

    /**
     * Resolved public URL for the employee avatar. Null when no file
     * is uploaded — the frontend shows generated initials as a
     * fallback. Uses the `public` disk so `storage:link` must have
     * been run once to expose `/storage/avatars/...`.
     */
    public function getAvatarUrlAttribute(): ?string
    {
        return $this->avatar_path
            ? \Illuminate\Support\Facades\Storage::disk('public')->url($this->avatar_path)
            : null;
    }

    /** Resolved public URL for the national-ID front image (FEAT-001). */
    public function getIdFrontUrlAttribute(): ?string
    {
        return $this->id_front_path
            ? \Illuminate\Support\Facades\Storage::disk('public')->url($this->id_front_path)
            : null;
    }

    /** Resolved public URL for the national-ID back image (FEAT-001). */
    public function getIdBackUrlAttribute(): ?string
    {
        return $this->id_back_path
            ? \Illuminate\Support\Facades\Storage::disk('public')->url($this->id_back_path)
            : null;
    }

    public function getYearsOfServiceAttribute(): int
    {
        return $this->hire_date?->diffInYears(now()) ?? 0;
    }

    public function getYearsOfExperienceAttribute(): ?int
    {
        return $this->graduation_date?->diffInYears(now());
    }
}
