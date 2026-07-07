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
        'category_id', 'skill_id', 'level_id', 'text_ar', 'text_en',
        'explanation_ar', 'explanation_en', 'type', 'is_reverse', 'points', 'order', 'is_active',
    ];

    protected $casts = ['is_active' => 'boolean', 'is_reverse' => 'boolean'];

    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()->logFillable()->logOnlyDirty()->dontLogEmptyChanges();
    }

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
     * Options shown on the student take screen: question → category → assessment.
     * Likert items use the positive scale; reverse-worded questions are scored in SaveAnswer.
     */
    public function resolvedTakeOptions(): Collection
    {
        if ($this->relationLoaded('options') && $this->options->isNotEmpty()) {
            return $this->options->sortBy('order')->values();
        }

        $category = $this->relationLoaded('category') ? $this->category : null;
        if ($category?->relationLoaded('options') && $category->options->isNotEmpty()) {
            return $this->likertOptions($category->options);
        }

        $assessment = $category?->relationLoaded('assessment') ? $category->assessment : null;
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
