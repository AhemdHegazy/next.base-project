<?php

namespace App\Models;

use App\Enums\PayScheme;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

/**
 * @property string $id
 * @property string $code
 * @property string $name
 * @property PayScheme $pay_scheme
 * @property string|null $description
 * @property bool $is_active
 * @property int $sort_order
 */
class EmployeeType extends Model
{
    use HasFactory;

    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = ['code', 'name', 'pay_scheme', 'description', 'is_active', 'sort_order'];

    protected function casts(): array
    {
        return [
            'pay_scheme' => PayScheme::class,
            'is_active' => 'boolean',
            'sort_order' => 'integer',
        ];
    }

    protected static function boot(): void
    {
        parent::boot();
        static::creating(function (EmployeeType $type): void {
            if (empty($type->id)) {
                $type->id = (string) Str::uuid();
            }
        });
    }

    public function scopeActive(Builder $query): Builder
    {
        return $query->where('is_active', true);
    }
}
