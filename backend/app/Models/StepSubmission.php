<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;

class StepSubmission extends Model
{
    use HasFactory;

    protected $fillable = [
        'step_id', 'student_id', 'status', 'content_json',
        'grade_awarded', 'approved_by', 'approved_at', 'teacher_note_ar',
    ];

    protected function casts(): array
    {
        return [
            'content_json' => 'array',
            'approved_at'  => 'datetime',
        ];
    }

    public function step(): BelongsTo
    {
        return $this->belongsTo(Activity::class, 'step_id');
    }

    public function student(): BelongsTo
    {
        return $this->belongsTo(User::class, 'student_id');
    }

    public function approver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approved_by');
    }

    public function passportRecord(): HasOne
    {
        return $this->hasOne(PassportRecord::class);
    }

    public function isApproved(): bool
    {
        return $this->status === 'approved';
    }
}
