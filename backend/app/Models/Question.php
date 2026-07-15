<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Collection;
use Spatie\Activitylog\Support\LogOptions;
use Spatie\Activitylog\Models\Concerns\LogsActivity;

class Question extends Model
{
    use HasFactory, LogsActivity;

    protected $fillable = [
        'assessment_id', 'category_id', 'skill_id', 'level_id', 'text_ar', 'text_en',
        'explanation_ar', 'explanation_en', 'type', 'is_reverse', 'points', 'order', 'is_active',
    ];

    protected $casts = ['is_active' => 'boolean', 'is_reverse' => 'boolean'];

    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()->logFillable()->logOnlyDirty()->dontLogEmptyChanges();
    }

    /** The assessment this question belongs to. Domains are shared, so they cannot imply it. */
    public function assessment(): BelongsTo
    {
        return $this->belongsTo(Assessment::class);
    }

    /** The (global) skill domain this question measures. */
    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }

    public function skill(): BelongsTo
    {
        return $this->belongsTo(Skill::class);
    }

    public function level(): BelongsTo
    {
        return $this->belongsTo(Level::class);
    }

    public function options(): HasMany
    {
        return $this->hasMany(Option::class)->orderBy('order');
    }

    /**
     * Options shown on the student take screen: question → domain → assessment.
     * Likert items use the positive scale; reverse-worded questions are scored in SaveAnswer.
     *
     * The domain tier must be loaded already scoped to THIS question's assessment
     * (see AttemptController::buildTakePayload) — a shared domain's options span
     * every assessment otherwise. The assessment tier is read off the question
     * directly now that domains no longer belong to one.
     */
    public function resolvedTakeOptions(): Collection
    {
        if ($this->relationLoaded('options') && $this->options->isNotEmpty()) {
            return $this->options->sortBy('order')->values();
        }

        $category = $this->relationLoaded('category') ? $this->category : null;
        if ($category?->relationLoaded('allOptions') && $category->allOptions->isNotEmpty()) {
            return $this->likertOptions($category->allOptions);
        }

        $assessment = $this->relationLoaded('assessment') ? $this->assessment : null;
        if ($assessment?->relationLoaded('options') && $assessment->options->isNotEmpty()) {
            return $this->likertOptions($assessment->options);
        }

        return collect();
    }

    private function likertOptions(Collection $options): Collection
    {
        $positive = $options->where('type', 'positive')->sortBy('order')->values();

        return $positive->isNotEmpty() ? $positive : $options->sortBy('order')->values();
    }
}
