<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Str;

/**
 * @property string        $id
 * @property string        $account_name
 * @property string        $bank_name
 * @property string|null   $branch
 * @property string        $account_number
 * @property string|null   $iban
 * @property string|null   $swift_bic
 * @property string|null   $extra_info
 * @property string        $currency_id
 * @property bool          $is_default
 * @property bool          $is_active
 * @property Currency      $currency
 */
class BankAccount extends Model
{
    use HasFactory, SoftDeletes;

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'account_name',
        'bank_name',
        'branch',
        'account_number',
        'iban',
        'swift_bic',
        'currency_id',
        'is_default',
        'is_active',
        'extra_info',
    ];

    protected function casts(): array
    {
        return [
            'is_default' => 'boolean',
            'is_active' => 'boolean',
        ];
    }

    protected static function boot(): void
    {
        parent::boot();

        static::creating(function (self $account): void {
            if (empty($account->id)) {
                $account->id = (string) Str::uuid();
            }
        });
    }

    public function currency(): BelongsTo
    {
        return $this->belongsTo(Currency::class);
    }

    public function scopeActive(Builder $query): Builder
    {
        return $query->where('is_active', true);
    }
}
