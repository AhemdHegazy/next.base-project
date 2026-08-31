<?php

namespace App\Models;

use App\Enums\AccessPermission;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

/**
 * @property string $id
 * @property string $user_id
 * @property string $permission
 */
class AccessGrant extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'user_id',
        'permission',
    ];

    protected function casts(): array
    {
        return [
            'permission' => AccessPermission::class,
        ];
    }

    protected static function boot(): void
    {
        parent::boot();

        static::creating(function (AccessGrant $grant): void {
            if (empty($grant->id)) {
                $grant->id = (string) Str::uuid();
            }
        });
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
