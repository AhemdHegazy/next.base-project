<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Str;

/**
 * @property string              $id
 * @property string              $project_id
 * @property string|null         $invoice_id
 * @property int                 $amount_piasters
 * @property string              $paid_on
 * @property bool                $collected
 * @property string|null         $attachment_id
 * @property string|null         $note
 * @property string|null         $created_by_user_id
 * @property Project             $project
 * @property Invoice|null        $invoice
 * @property ProjectAttachment|null $attachment
 * @property User|null           $createdBy
 */
class ProjectPayment extends Model
{
    use HasFactory, SoftDeletes;

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'project_id',
        'invoice_id',
        'amount_piasters',
        'paid_on',
        'collected',
        'attachment_id',
        'note',
        'created_by_user_id',
    ];

    protected function casts(): array
    {
        return [
            'amount_piasters' => 'integer',
            'paid_on' => 'date',
            'collected' => 'boolean',
        ];
    }

    protected static function boot(): void
    {
        parent::boot();

        static::creating(function (self $payment): void {
            if (empty($payment->id)) {
                $payment->id = (string) Str::uuid();
            }
        });
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function invoice(): BelongsTo
    {
        return $this->belongsTo(Invoice::class);
    }

    public function attachment(): BelongsTo
    {
        return $this->belongsTo(ProjectAttachment::class, 'attachment_id');
    }

    public function createdBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by_user_id');
    }
}
