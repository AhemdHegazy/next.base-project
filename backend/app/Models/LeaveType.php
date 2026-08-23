<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Str;

/**
 * Admin-configurable leave type (annual / sick / emergency / unpaid / …).
 *
 * Behaviour is driven entirely by the config columns — never hardcode a
 * leave type UUID; use `code` on the rare occasion logic must identify
 * a specific seeded type.
 *
 * @property string $id
 * @property string $code
 * @property string $name_en
 * @property string|null $name_ar
 * @property string|null $description
 * @property bool $is_paid
 * @property bool $requires_attachment
 * @property bool $allow_half_day
 * @property bool $allow_negative_balance
 * @property bool $deduct_from_balance
 * @property float|null $default_days_per_year
 * @property string $color
 * @property bool $is_active
 * @property int $sort_order
 */
class LeaveType extends Model
{
    use HasFactory, SoftDeletes;

    public $incrementing = false;

    protected $keyType = 'string';

    protected $hidden = [
        // Soft-delete-aware unique index helper (generated column).
        'code_for_unique',
    ];

    protected $fillable = [
        'code',
        'name_en',
        'name_ar',
        'description',
        'is_paid',
        'requires_attachment',
        'allow_half_day',
        'allow_negative_balance',
        'deduct_from_balance',
        'default_days_per_year',
        'color',
        'is_active',
        'sort_order',
        'created_by',
        'updated_by',
    ];

    protected function casts(): array
    {
        return [
            'is_paid' => 'boolean',
            'requires_attachment' => 'boolean',
            'allow_half_day' => 'boolean',
            'allow_negative_balance' => 'boolean',
            'deduct_from_balance' => 'boolean',
            'default_days_per_year' => 'float',
            'is_active' => 'boolean',
            'sort_order' => 'integer',
        ];
    }

    protected static function boot(): void
    {
        parent::boot();

        static::creating(function (LeaveType $type): void {
            if (empty($type->id)) {
                $type->id = (string) Str::uuid();
            }
        });
    }

    // ---------- Relationships ----------

    public function leaveRequests(): HasMany
    {
        return $this->hasMany(LeaveRequest::class);
    }

    public function balances(): HasMany
    {
        return $this->hasMany(EmployeeLeaveBalance::class);
    }

    public function createdBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function updatedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by');
    }

    // ---------- Scopes ----------

    public function scopeActive(Builder $query): Builder
    {
        return $query->where('is_active', true);
    }

    // ---------- Helpers ----------

    /** True when requests or balances reference this type — block hard delete. */
    public function isReferenced(): bool
    {
        return $this->leaveRequests()->withTrashed()->exists()
            || $this->balances()->exists();
    }
}
