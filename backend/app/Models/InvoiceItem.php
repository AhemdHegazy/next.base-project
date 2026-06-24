<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

/**
 * @property string $id
 * @property string $invoice_id
 * @property int    $position
 * @property string $description
 * @property int    $lump_sum_minor_units
 * @property string $billing_percent
 * @property int    $amount_minor_units
 * @property Invoice $invoice
 */
class InvoiceItem extends Model
{
    use HasFactory;

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'invoice_id',
        'position',
        'description',
        'lump_sum_minor_units',
        'billing_percent',
        'amount_minor_units',
    ];

    protected function casts(): array
    {
        return [
            'position' => 'integer',
            'lump_sum_minor_units' => 'integer',
            'billing_percent' => 'decimal:2',
            'amount_minor_units' => 'integer',
        ];
    }

    protected static function boot(): void
    {
        parent::boot();

        static::creating(function (self $row): void {
            if (empty($row->id)) {
                $row->id = (string) Str::uuid();
            }
        });
    }

    public function invoice(): BelongsTo
    {
        return $this->belongsTo(Invoice::class);
    }
}
