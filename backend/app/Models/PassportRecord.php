<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

class PassportRecord extends Model
{
    use HasFactory;

    protected $fillable = [
        'student_id', 'step_submission_id', 'category_id',
        'score_percentage', 'uuid', 'issued_at',
        'pdf_path', 'badge_path', 'fields_json', 'is_ready',
        'total_score', 'has_badge', 'celebration_level',
        'passport_notified_at', 'badge_notified_at',
    ];

    protected function casts(): array
    {
        return [
            'fields_json'          => 'array',
            'issued_at'            => 'datetime',
            'score_percentage'     => 'decimal:2',
            'total_score'          => 'integer',
            'has_badge'            => 'boolean',
            'celebration_level'    => 'integer',
            'passport_notified_at' => 'datetime',
            'badge_notified_at'    => 'datetime',
        ];
    }

    protected static function boot(): void
    {
        parent::boot();
        static::creating(function (self $record) {
            if (empty($record->uuid)) {
                $record->uuid = (string) Str::uuid();
            }
        });
    }

    public function student(): BelongsTo
    {
        return $this->belongsTo(User::class, 'student_id');
    }

    public function stepSubmission(): BelongsTo
    {
        return $this->belongsTo(StepSubmission::class);
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }
}
