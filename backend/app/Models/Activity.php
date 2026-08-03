<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Activity extends Model
{
    use HasFactory;

    protected $fillable = [
        // legacy fields
        'station', 'title_ar', 'title_en', 'type', 'modality',
        'duration_hours', 'duration_minutes',
        'min_score', 'max_score', 'rubric_json', 'order',
        // journey fields
        'journey_id', 'phase_id', 'station_id',
        'is_primary', 'grade_upper', 'grade_lower',
        'config_json', 'approval_indicator',
        'criterion_lower_ar', 'criterion_upper_ar',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'rubric_json'  => 'array',
            'config_json'  => 'array',
            'is_primary'   => 'boolean',
            'is_active'    => 'boolean',
        ];
    }

    // ── Legacy relation ──────────────────────────────────────────────────────
    public function grades(): HasMany
    {
        return $this->hasMany(StudentGrade::class);
    }

    // ── Journey relations ────────────────────────────────────────────────────
    public function journey(): BelongsTo
    {
        return $this->belongsTo(Journey::class);
    }

    public function phase(): BelongsTo
    {
        return $this->belongsTo(JourneyPhase::class, 'phase_id');
    }

    public function journeyStation(): BelongsTo
    {
        return $this->belongsTo(JourneyStation::class, 'station_id');
    }

    public function submissions(): HasMany
    {
        return $this->hasMany(StepSubmission::class, 'step_id');
    }

    public function groupPosts(): HasMany
    {
        return $this->hasMany(GroupPost::class, 'step_id');
    }

    public function visualLayout(): HasOne
    {
        return $this->hasOne(ActivityVisualLayout::class);
    }

    protected static function booted(): void
    {
        static::deleting(function (Activity $activity): void {
            $activity->visualLayout?->delete();
        });
    }

    // ── Helper ───────────────────────────────────────────────────────────────
    public function submissionFor(int $studentId): ?StepSubmission
    {
        return $this->submissions()->where('student_id', $studentId)->first();
    }
}
