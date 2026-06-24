<?php

namespace App\Models;

use App\Enums\AttachmentDeletionRequestStatus;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

/**
 * @property string                        $id
 * @property string                        $attachment_id
 * @property string                        $project_id
 * @property string|null                   $requested_by_user_id
 * @property string                        $reason
 * @property AttachmentDeletionRequestStatus $status
 * @property string|null                   $reviewed_by_user_id
 * @property \Illuminate\Support\Carbon|null $reviewed_at
 * @property string|null                   $review_note
 * @property ProjectAttachment             $attachment
 * @property Project                       $project
 * @property User|null                     $requestedBy
 * @property User|null                     $reviewedBy
 */
class ProjectAttachmentDeletionRequest extends Model
{
    use HasFactory;

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'attachment_id',
        'project_id',
        'requested_by_user_id',
        'reason',
        'status',
        'reviewed_by_user_id',
        'reviewed_at',
        'review_note',
    ];

    protected function casts(): array
    {
        return [
            'status' => AttachmentDeletionRequestStatus::class,
            'reviewed_at' => 'datetime',
        ];
    }

    protected static function boot(): void
    {
        parent::boot();

        static::creating(function (self $request): void {
            if (empty($request->id)) {
                $request->id = (string) Str::uuid();
            }
        });
    }

    public function attachment(): BelongsTo
    {
        return $this->belongsTo(ProjectAttachment::class, 'attachment_id');
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function requestedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'requested_by_user_id');
    }

    public function reviewedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by_user_id');
    }
}
