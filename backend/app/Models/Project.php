<?php

namespace App\Models;

use App\Enums\ProjectStatus;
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
 * @property string         $name
 * @property string|null    $client_id
 * @property string|null    $service_id
 * @property string         $project_kind_id
 * @property string|null    $country_id
 * @property string|null    $description
 * @property string|null    $address
 * @property string|null    $contact_person_name
 * @property string|null    $contact_person_email
 * @property string|null    $contact_person_phone
 * @property string|null    $image_path
 * @property ProjectStatus  $status
 * @property Country|null   $country
 * @property Client|null    $client
 * @property Service|null   $service
 * @property ProjectKind    $projectKind
 */
class Project extends Model
{
    use HasFactory, SoftDeletes;

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'code',
        'name',
        'client_id',
        'service_id',
        'project_kind_id',
        'country_id',
        'description',
        'address',
        'contact_person_name',
        'contact_person_email',
        'contact_person_phone',
        'image_path',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'status' => ProjectStatus::class,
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

    public function projectKind(): BelongsTo
    {
        return $this->belongsTo(ProjectKind::class);
    }

    public function country(): BelongsTo
    {
        return $this->belongsTo(Country::class);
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

    // ---------- Scopes ----------

    public function scopeActive(Builder $query): Builder
    {
        return $query->where('status', ProjectStatus::Active->value);
    }
}
