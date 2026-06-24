<?php

namespace App\Models;

use App\Enums\ProjectAttachmentType;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Str;

/**
 * @property string                   $id
 * @property string                   $project_id
 * @property string                   $file_path
 * @property string                   $file_name
 * @property ProjectAttachmentType    $file_type
 * @property string                   $mime_type
 * @property int                      $file_size_bytes
 * @property string|null              $uploaded_by_user_id
 * @property Project                  $project
 * @property User|null                $uploadedBy
 * @property ProjectAttachmentDeletionRequest|null $deletionRequest
 */
class ProjectAttachment extends Model
{
    use HasFactory, SoftDeletes;

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'project_id',
        'file_path',
        'file_name',
        'file_type',
        'mime_type',
        'file_size_bytes',
        'uploaded_by_user_id',
    ];

    protected function casts(): array
    {
        return [
            'file_type' => ProjectAttachmentType::class,
            'file_size_bytes' => 'integer',
        ];
    }

    protected static function boot(): void
    {
        parent::boot();

        static::creating(function (self $attachment): void {
            if (empty($attachment->id)) {
                $attachment->id = (string) Str::uuid();
            }
        });
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function uploadedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'uploaded_by_user_id');
    }

    public function deletionRequest(): HasOne
    {
        return $this->hasOne(ProjectAttachmentDeletionRequest::class, 'attachment_id');
    }
}
