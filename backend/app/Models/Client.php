<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Str;

/**
 * @property string      $id
 * @property string      $name_en
 * @property string|null $name_ar
 * @property string|null $type
 * @property string|null $contact_person
 * @property string|null $phone
 * @property string|null $email
 * @property string|null $address
 * @property string      $status
 */
class Client extends Model
{
    use HasFactory, SoftDeletes;

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'name_en',
        'name_ar',
        'type',
        'contact_person',
        'phone',
        'email',
        'address',
        'status',
    ];

    protected static function boot(): void
    {
        parent::boot();

        static::creating(function (Client $client): void {
            if (empty($client->id)) {
                $client->id = (string) Str::uuid();
            }
        });
    }

    // ---------- Relationships ----------

    public function projects(): HasMany
    {
        return $this->hasMany(Project::class);
    }

    public function getNameAttribute(): ?string
    {
        return $this->name_en ?? $this->name_ar ?? null;
    }

    // ---------- Scopes ----------

    public function scopeActive(Builder $query): Builder
    {
        return $query->where('status', 'active');
    }
}
