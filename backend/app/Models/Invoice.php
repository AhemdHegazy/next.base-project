<?php

namespace App\Models;

use App\Enums\InvoiceStatus;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Str;

/**
 * @property string         $id
 * @property string         $project_id
 * @property string         $client_id
 * @property string         $currency_id
 * @property string|null    $bank_account_id
 * @property string         $invoice_number
 * @property string         $subject
 * @property \Carbon\Carbon $invoice_date
 * @property bool           $vat_applicable
 * @property string         $vat_percent
 * @property int            $subtotal_minor_units
 * @property int            $vat_minor_units
 * @property int            $total_minor_units
 * @property string|null    $signature_html_snapshot
 * @property string|null    $footer_html_snapshot
 * @property string|null    $logo_path_snapshot
 * @property InvoiceStatus  $status
 * @property \Carbon\Carbon|null $sent_at
 * @property \Carbon\Carbon|null $paid_at
 * @property string|null    $created_by_user_id
 * @property Project        $project
 * @property Client         $client
 * @property Currency       $currency
 * @property BankAccount|null $bankAccount
 * @property \Illuminate\Database\Eloquent\Collection<int, InvoiceItem> $items
 * @property \Illuminate\Database\Eloquent\Collection<int, ProjectPayment> $payments
 */
class Invoice extends Model
{
    use HasFactory, SoftDeletes;

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'project_id',
        'client_id',
        'currency_id',
        'bank_account_id',
        'invoice_number',
        'subject',
        'invoice_date',
        'taxable',
        'vat_applicable',
        'vat_percent',
        'subtotal_minor_units',
        'vat_minor_units',
        'total_minor_units',
        'signature_html_snapshot',
        'footer_html_snapshot',
        'logo_path_snapshot',
        'footer_logo_path_snapshot',
        'stamp_path_snapshot',
        'status',
        'sent_at',
        'paid_at',
        'created_by_user_id',
    ];

    protected function casts(): array
    {
        return [
            'invoice_date' => 'date',
            'taxable' => 'boolean',
            'vat_applicable' => 'boolean',
            'vat_percent' => 'decimal:2',
            'subtotal_minor_units' => 'integer',
            'vat_minor_units' => 'integer',
            'total_minor_units' => 'integer',
            'status' => InvoiceStatus::class,
            'sent_at' => 'datetime',
            'paid_at' => 'datetime',
        ];
    }

    protected static function boot(): void
    {
        parent::boot();

        static::creating(function (self $invoice): void {
            if (empty($invoice->id)) {
                $invoice->id = (string) Str::uuid();
            }
        });
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function client(): BelongsTo
    {
        return $this->belongsTo(Client::class);
    }

    public function currency(): BelongsTo
    {
        return $this->belongsTo(Currency::class);
    }

    public function bankAccount(): BelongsTo
    {
        return $this->belongsTo(BankAccount::class);
    }

    public function items(): HasMany
    {
        return $this->hasMany(InvoiceItem::class)->orderBy('position');
    }

    public function createdBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by_user_id');
    }

    public function payments(): HasMany
    {
        return $this->hasMany(ProjectPayment::class);
    }
}
