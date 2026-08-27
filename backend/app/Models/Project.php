<?php

namespace App\Models;

use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Str;

/**
 * @property string         $id
 * @property string         $code
 * @property string|null    $year
 * @property int|null       $version
 * @property string         $name
 * @property string|null    $client_id
 * @property string|null    $service_id
 * @property string         $project_kind_id
 * @property string|null    $country_id
 * @property string|null    $project_manager_id
 * @property string|null    $accountant_id
 * @property string|null    $description
 * @property string|null    $address
 * @property string|null    $contact_person_name
 * @property string|null    $contact_person_email
 * @property string|null    $contact_person_phone
 * @property string|null    $image_path
 * @property string|null    $estimated_hours_admin
 * @property string|null    $estimated_hours_manager
 * @property int|null       $contract_price_piasters
 * @property int|null       $margin_price_piasters
 * @property \Carbon\Carbon|null $hours_breached_at
 * @property string|null    $project_status_id
 * @property ProjectStatus|null $projectStatus
 * @property Country|null   $country
 * @property Client|null    $client
 * @property Service|null   $service
 * @property ProjectKind    $projectKind
 * @property Employee|null  $projectManager
 * @property \Illuminate\Database\Eloquent\Collection<int, Employee> $managers
 * @property User|null      $accountant
 */
class Project extends Model
{
    use HasFactory, SoftDeletes;

    public $incrementing = false;

    protected $keyType = 'string';

    protected $hidden = [
        // Soft-delete-aware unique index helpers.
        'code_for_unique',
        'client_id_for_unique',
        'projects_active_for_unique',
    ];

    protected $fillable = [
        'code',
        'year',
        'version',
        'name',
        'client_id',
        'service_id',
        'project_kind_id',
        'country_id',
        'project_manager_id',
        'accountant_id',
        'description',
        'address',
        'contact_person_name',
        'contact_person_email',
        'contact_person_phone',
        'image_path',
        'estimated_hours_admin',
        'estimated_hours_manager',
        'contract_price_piasters',
        'margin_price_piasters',
        'hours_breached_at',
        'next_payment_date',
        'next_payment_value_piasters',
        'next_payment_alert_sent_at',
        'project_status_id',
    ];

    protected function casts(): array
    {
        return [
            'version' => 'integer',
            'estimated_hours_admin' => 'decimal:2',
            'estimated_hours_manager' => 'decimal:2',
            'contract_price_piasters' => 'integer',
            'margin_price_piasters' => 'integer',
            'hours_breached_at' => 'datetime',
            'next_payment_date' => 'date',
            'next_payment_value_piasters' => 'integer',
        ];
    }

    protected static function boot(): void
    {
        parent::boot();

        static::creating(function (Project $project): void {
            if (empty($project->id)) {
                $project->id = (string) Str::uuid();
            }
        });

        // Physical sentinel for projects_client_kind_version_unique — MariaDB
        // cannot use a generated column over client_id (FK + nullOnDelete).
        static::saving(function (Project $project): void {
            $project->client_id_for_unique = $project->client_id ?? '__NO_CLIENT__';
        });
    }

    // ---------- Relationships ----------

    public function client(): BelongsTo
    {
        return $this->belongsTo(Client::class);
    }

    public function service(): BelongsTo
    {
        return $this->belongsTo(Service::class);
    }

    public function services(): BelongsToMany
    {
        return $this->belongsToMany(Service::class, 'project_service')
            ->withTimestamps();
    }

    public function projectKind(): BelongsTo
    {
        return $this->belongsTo(ProjectKind::class);
    }

    public function country(): BelongsTo
    {
        return $this->belongsTo(Country::class);
    }

    /**
     * Admin-managed lifecycle status. Replaces the old `status` enum.
     * Nullable in principle (FK is nullable for safe backfill), but
     * `ProjectService` always assigns the default status on create.
     */
    public function projectStatus(): BelongsTo
    {
        return $this->belongsTo(ProjectStatus::class, 'project_status_id');
    }

    /**
     * Lead Project Manager — single nullable Employee per project.
     * Distinct from `Employee::manager()` (HR reporting chain) and
     * from `project_employee.role='lead'` (per-project pivot hint).
     * This relationship is what scopes manager dashboards.
     */
    public function projectManager(): BelongsTo
    {
        return $this->belongsTo(Employee::class, 'project_manager_id');
    }

    /**
     * Project managers assigned to this project. This pivot is the source of
     * truth; `project_manager_id` is retained as a temporary legacy mirror.
     */
    public function managers(): BelongsToMany
    {
        return $this->belongsToMany(Employee::class, 'project_manager')
            ->withTimestamps();
    }

    /**
     * Single nullable accountant per project. The accountant is a
     * `User` (no Employee record) — distinct from `projectManager`,
     * which is an Employee. Set at create time (defaulted to the oldest
     * accountant user by `ProjectService::createProject`) and used by
     * the role-scoped list filter + finance views.
     */
    public function accountant(): BelongsTo
    {
        return $this->belongsTo(User::class, 'accountant_id');
    }

    public function employees(): BelongsToMany
    {
        return $this->belongsToMany(Employee::class, 'project_employee')
            ->withPivot('role', 'assigned_at')
            ->withTimestamps();
    }

    public function timesheetEntries(): HasMany
    {
        return $this->hasMany(TimesheetEntry::class);
    }

    public function attachments(): HasMany
    {
        return $this->hasMany(ProjectAttachment::class);
    }

    public function deletionRequests(): HasMany
    {
        return $this->hasMany(ProjectAttachmentDeletionRequest::class);
    }

    public function payments(): HasMany
    {
        return $this->hasMany(ProjectPayment::class);
    }

    public function invoices(): HasMany
    {
        return $this->hasMany(Invoice::class);
    }

    // ---------- Scopes ----------

    /**
     * "Active" projects are now those whose linked status is non-terminal
     * (the old `status = 'active'`). Projects with a terminal status —
     * the old `archived` — are excluded.
     */
    public function scopeActive(Builder $query): Builder
    {
        return $query->whereHas('projectStatus', fn (Builder $q) => $q->where('is_terminal', false));
    }

    /** Projects led by the given employee (used for manager-scoped lists). */
    public function scopeManagedBy(Builder $query, string $employeeId): Builder
    {
        return $query->whereHas(
            'managers',
            fn (Builder $manager) => $manager->where('employees.id', $employeeId),
        );
    }

    /**
     * Projects that list any of the given employees on the `project_manager`
     * pivot (not the legacy `project_manager_id` column). Empty input is a
     * no-op so callers can pass a user-supplied list without branching.
     *
     * @param  list<string>  $employeeIds
     */
    public function scopeManagedByAny(Builder $query, array $employeeIds): Builder
    {
        $employeeIds = array_values(array_unique(array_filter(
            $employeeIds,
            fn (mixed $id): bool => is_string($id) && $id !== '',
        )));

        if ($employeeIds === []) {
            return $query;
        }

        return $query->whereHas(
            'managers',
            fn (Builder $manager) => $manager->whereIn('employees.id', $employeeIds),
        );
    }
}
