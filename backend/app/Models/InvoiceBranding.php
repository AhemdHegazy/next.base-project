<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

/**
 * @property string      $id
 * @property string|null $signature_html
 * @property string|null $footer_html
 * @property string|null $logo_path
 * @property string|null $footer_logo_path
 * @property string|null $stamp_path
 * @property string|null $updated_by
 */
class InvoiceBranding extends Model
{
    use HasFactory;

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'signature_html',
        'footer_html',
        'logo_path',
        'footer_logo_path',
        'stamp_path',
        'updated_by',
    ];

    protected static function boot(): void
    {
        parent::boot();

        static::creating(function (self $row): void {
            if (empty($row->id)) {
                $row->id = (string) Str::uuid();
            }
        });
    }

    public function lastUpdatedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by');
    }
}
