<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class AdminAuditLog extends Model
{
    use HasFactory;

    /**
     * The attributes that are mass assignable.
     *
     * @var array<int, string>
     */
    protected $fillable = [
        'id',
        'admin_id',
        'action',
        'resource_type',
        'resource_id',
        'old_values',
        'new_values',
        'description',
        'metadata',
        'ip_address',
        'user_agent',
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
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'old_values' => 'array',
            'new_values' => 'array',
            'metadata' => 'array',
            'created_at' => 'datetime',
            'updated_at' => 'datetime',
        ];
    }

    /**
     * Get the admin user who performed this action.
     */
    public function admin()
    {
        return $this->belongsTo(User::class, 'admin_id');
    }

    /**
     * Get the resource that was affected.
     */
    public function resource()
    {
        return $this->morphTo('resource', 'resource_type', 'resource_id');
    }

    /**
     * Automatically update metadata when old_values, new_values, or description change.
     */
    protected static function boot()
    {
        parent::boot();

        // Generate UUID for id if not set
        static::creating(function ($auditLog) {
            if (empty($auditLog->id)) {
                $auditLog->id = (string) \Illuminate\Support\Str::uuid();
            }
        });

        // Update metadata before saving
        static::saving(function ($auditLog) {
            // Always regenerate metadata from current values
            // Use setAttribute to ensure proper casting
            $auditLog->setAttribute('metadata', [
                'old_values' => $auditLog->old_values ?? [],
                'new_values' => $auditLog->new_values ?? [],
                'description' => $auditLog->description ?? '',
            ]);
        });
    }

    /**
     * Get action_type (alias for action).
     * 
     * @return string
     */
    public function getActionTypeAttribute(): string
    {
        return $this->action;
    }

    /**
     * Get target_type (alias for resource_type).
     * 
     * @return string
     */
    public function getTargetTypeAttribute(): string
    {
        return $this->resource_type;
    }

    /**
     * Get target_id (alias for resource_id).
     * 
     * @return string|int|null
     */
    public function getTargetIdAttribute(): string|int|null
    {
        return $this->resource_id;
    }

    /**
     * Create an audit log entry.
     * 
     * This is the centralized logging method used throughout the application.
     * It automatically captures:
     * - admin_id from authenticated user
     * - ip_address from request
     * - user_agent from request
     * - created_at timestamp
     * - metadata (auto-generated from old_values, new_values, description)
     * 
     * @param string $action The action being performed (e.g., 'provider.approve', 'listing.feature')
     * @param string $resourceType The type of resource (e.g., 'Provider', 'Listing', 'Booking', 'Review')
     * @param string|int|null $resourceId The ID of the affected resource (supports UUID strings and integers)
     * @param array|null $oldValues Previous state (for updates)
     * @param array|null $newValues New state (for updates)
     * @param string|null $description Human-readable description
     * @return self
     */
    public static function log(
        string $action,
        string $resourceType,
        string|int|null $resourceId = null,
        ?array $oldValues = null,
        ?array $newValues = null,
        ?string $description = null
    ): self {
        // Metadata will be auto-generated in the boot method
        return self::create([
            'admin_id' => auth()->id(),
            'action' => $action,
            'resource_type' => $resourceType,
            'resource_id' => $resourceId,
            'old_values' => $oldValues,
            'new_values' => $newValues,
            'description' => $description,
            'ip_address' => request()->ip(),
            'user_agent' => request()->userAgent(),
        ]);
    }
}
