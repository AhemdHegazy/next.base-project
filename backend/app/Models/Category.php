<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Spatie\Activitylog\Support\LogOptions;
use Spatie\Activitylog\Models\Concerns\LogsActivity;

/**
 * A skill domain (المهارات الذهنية / الرقمية / الشخصية / الاجتماعية).
 *
 * Domains are GLOBAL: one shared set, used by every assessment that links to
 * them via the assessment_category pivot, and also by career paths, passport
 * designs and the compass. A domain is not owned by an assessment.
 *
 * Consequence: the child relations below span EVERY assessment. They are named
 * `all*` so that using one unscoped is a visible choice rather than an accident
 * — scope them by assessment_id whenever you mean "this assessment's".
 */
class Category extends Model
{
    use HasFactory, LogsActivity;

    protected $fillable = [
        'name_ar', 'name_en', 'description_ar',
        'description_en', 'color', 'weight', 'order',
    ];

    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()->logFillable()->logOnlyDirty()->dontLogEmptyChanges();
    }

    /** The assessments that test this domain. */
    public function assessments(): BelongsToMany
    {
        return $this->belongsToMany(Assessment::class);
    }

    /**
     * The skills that belong to this domain. Unlike the `all*` relations below,
     * this one is genuinely domain-scoped — a skill has exactly one domain and
     * is not shared across assessments.
     */
    public function skills(): HasMany
    {
        return $this->hasMany(Skill::class)->orderBy('name_ar');
    }

    /** Questions in this domain across ALL assessments. */
    public function allQuestions(): HasMany
    {
        return $this->hasMany(Question::class)->orderBy('order');
    }

    /** Domain-scoped recommendations across ALL assessments. */
    public function allRecommendations(): HasMany
    {
        return $this->hasMany(Recommendation::class);
    }

    /** Domain-scoped answer options across ALL assessments. */
    public function allOptions(): HasMany
    {
        return $this->hasMany(Option::class)->orderBy('type')->orderBy('order');
    }

    /**
     * Score bands for this domain.
     *
     * Domains are global, so their bands are too — Level::forCategory() matches
     * on category_id alone and ignores any assessment_id the row carries.
     */
    public function levels(): HasMany
    {
        return $this->hasMany(Level::class)->where('type', 'category')->orderBy('order');
    }

    public function careerPaths(): HasMany
    {
        return $this->hasMany(CareerPath::class);
    }

    public function relatedValueSkills(): HasMany
    {
        return $this->hasMany(RelatedValueSkill::class);
    }

    /** The domains a given assessment tests. */
    public function scopeForAssessment(Builder $query, int $assessmentId): Builder
    {
        return $query->whereHas('assessments', fn (Builder $q) => $q->whereKey($assessmentId));
    }
}
