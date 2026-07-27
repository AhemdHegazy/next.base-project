<?php

namespace App\Models;

use App\Enums\LeaveRequestActionType;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

/**
 * Append-only audit entry on a leave request. Created exclusively by
 * the leave services in the same transaction as the state change; no
 * update/delete path exists (UPDATED_AT is disabled).
 *
 * @property string $id
 * @property string $leave_request_id
 * @property string|null $actor_id
 * @property LeaveRequestActionType $action
 * @property string|null $previous_status
 * @property string|null $new_status
 * @property string|null $comment
 * @property array|null $metadata
 */
class LeaveRequestAction extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    public const UPDATED_AT = null;

    protected $fillable = [
        'leave_request_id',
        'actor_id',
        'action',
        'previous_status',
        'new_status',
        'comment',
        'metadata',
        'created_at',
    ];

    protected function casts(): array
    {
        return [
            'action' => LeaveRequestActionType::class,
            'metadata' => 'array',
            'created_at' => 'datetime',
        ];
    }

    protected static function boot(): void
    {
        parent::boot();

        static::creating(function (LeaveRequestAction $action): void {
            if (empty($action->id)) {
                $action->id = (string) Str::uuid();
            }
            if (empty($action->created_at)) {
                $action->created_at = now();
            }
        });
    }

    public function leaveRequest(): BelongsTo
    {
        return $this->belongsTo(LeaveRequest::class);
    }

    public function actor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'actor_id');
    }
}
