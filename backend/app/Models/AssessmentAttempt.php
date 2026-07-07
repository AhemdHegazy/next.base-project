<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class AssessmentAttempt extends Model
{
    use HasFactory;

    protected $fillable = [
        'student_id', 'assessment_id', 'assign_id',
        'started_at', 'completed_at', 'status',
        'total_score_percentage', 'level_id', 'passed',
    ];

    protected $casts = [
        'started_at'  => 'datetime',
        'completed_at' => 'datetime',
        'passed'      => 'boolean',
    ];

    public function student(): BelongsTo
    {
        return $this->belongsTo(User::class, 'student_id');
    }

    public function assessment(): BelongsTo
    {
        return $this->belongsTo(Assessment::class);
    }

    public function assign(): BelongsTo
    {
        return $this->belongsTo(Assign::class);
    }

    public function level(): BelongsTo
    {
        return $this->belongsTo(Level::class);
    }

    public function answers(): HasMany
    {
        return $this->hasMany(StudentAnswer::class, 'attempt_id');
    }

    public function categoryScores(): HasMany
    {
        return $this->hasMany(AttemptCategoryScore::class, 'attempt_id');
    }

    public function skillScores(): HasMany
    {
        return $this->hasMany(AttemptSkillScore::class, 'attempt_id');
    }
}
