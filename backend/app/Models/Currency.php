<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

/**
 * @property string $id
 * @property string $code
 * @property string $name
 * @property string $symbol
 * @property int    $decimals
 * @property bool   $is_default
 * @property bool   $is_active
 */
class Currency extends Model
{
    use HasFactory;

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'code',
        'name',
        'symbol',
        'decimals',
        'is_default',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'decimals' => 'integer',
            'is_default' => 'boolean',
            'is_active' => 'boolean',
        ];
    }

    protected static function boot(): void
    {
        parent::boot();

        static::creating(function (self $currency): void {
            if (empty($currency->id)) {
                $currency->id = (string) Str::uuid();
            }
            if (! empty($currency->code)) {
                $currency->code = strtoupper($currency->code);
            }
        });

        static::saving(function (self $currency): void {
            if (! empty($currency->code)) {
                $currency->code = strtoupper($currency->code);
            }
        });
    }

    public function scopeActive(Builder $query): Builder
    {
        return $query->where('is_active', true);
    }
}
