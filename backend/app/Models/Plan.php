<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Spatie\Activitylog\Models\Concerns\LogsActivity;
use Spatie\Activitylog\Support\LogOptions;

class Plan extends Model
{
    use HasFactory;
    use LogsActivity;

    protected $fillable = [
        'activity_id',
        'student_id',
        'journey_id',
        'assessment_attempt_id',
        'step_submission_id',
        'comment',
    ];

    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()->logFillable()->logOnlyDirty();
    }

    public function step(): BelongsTo
    {
        return $this->belongsTo(Activity::class, 'activity_id');
    }

    public function activity(): BelongsTo
    {
        return $this->belongsTo(Activity::class, 'activity_id');
    }

    public function student(): BelongsTo
    {
        return $this->belongsTo(User::class, 'student_id');
    }

    public function journey(): BelongsTo
    {
        return $this->belongsTo(Journey::class, 'journey_id');
    }

    public function assessmentAttempt(): BelongsTo
    {
        return $this->belongsTo(AssessmentAttempt::class, 'assessment_attempt_id');
    }

    public function stepSubmission(): BelongsTo
    {
        return $this->belongsTo(StepSubmission::class, 'step_submission_id');
    }

    public function sections(): HasMany
    {
        return $this->hasMany(PlanSection::class)->orderBy('order')->orderBy('id');
    }

    public function works(): HasMany
    {
        return $this->hasMany(PlanWork::class)->orderBy('order')->orderBy('id');
    }

    public function isEditable(): bool
    {
        $status = $this->stepSubmission?->status;
        return $status === null || in_array($status, ['not_started', 'in_progress'], true);
    }

    public function status(): string
    {
        return $this->stepSubmission?->status ?? 'not_started';
    }
}