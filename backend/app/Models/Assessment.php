<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;
use Spatie\Activitylog\Support\LogOptions;
use Spatie\Activitylog\Models\Concerns\LogsActivity;

class Assessment extends Model
{
    use HasFactory, LogsActivity;

    protected $fillable = [
        'title_ar', 'title_en', 'description_ar', 'description_en',
        'slug', 'duration_minutes', 'pass_score', 'is_active',
    ];

    protected $casts = ['is_active' => 'boolean'];

    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()->logFillable()->logOnlyDirty()->dontLogEmptyChanges();
    }

    protected static function booted(): void
    {
        static::creating(fn ($m) => $m->slug ??= self::uniqueSlug($m->title_en));
    }

    /**
     * title_en is optional and Arabic transliterates to an empty slug, so both
     * fall back to a stable base. assessments.slug is UNIQUE, so de-duplicate
     * too — otherwise the second Arabic-only assessment collides on '' and 500s.
     *
     * Mirrors Skill::uniqueSlug, which solved the same problem for skills.
     */
    public static function uniqueSlug(?string $source, ?int $ignoreId = null): string
    {
        $base = Str::slug((string) $source) ?: 'assessment';
        $slug = $base;
        $i    = 2;

        while (static::where('slug', $slug)->when($ignoreId, fn ($q) => $q->where('id', '!=', $ignoreId))->exists()) {
            $slug = "{$base}-{$i}";
            $i++;
        }

        return $slug;
    }

    /** The skill domains this assessment tests — a subset of the global set. */
    public function categories(): BelongsToMany
    {
        return $this->belongsToMany(Category::class)->orderBy('order');
    }

    /** This assessment's own questions, regardless of domain. */
    public function questions(): HasMany
    {
        return $this->hasMany(Question::class);
    }

    public function assigns(): HasMany
    {
        return $this->hasMany(Assign::class);
    }

    /**
     * Assessment-level recommendations only.
     *
     * Domain-scoped rows also carry an assessment_id (they have to — the domain
     * itself is shared and can't imply one), so without this filter they would
     * masquerade as assessment-level. Use Category::allRecommendations() for those.
     */
    public function recommendations(): HasMany
    {
        return $this->hasMany(Recommendation::class)->whereNull('category_id');
    }

    /**
     * Assessment-level answer options only — the fallback scale for questions
     * with no options of their own. Domain- and question-scoped rows carry an
     * assessment_id too, so they must be excluded here.
     */
    public function options(): HasMany
    {
        return $this->hasMany(Option::class)
            ->whereNull('category_id')
            ->whereNull('question_id')
            ->orderBy('type')
            ->orderBy('order');
    }

    /**
     * Assessment-level score bands only.
     *
     * Domain-scoped rows also carry an assessment_id (AssessmentLevelsSeeder
     * writes one), so without this filter they would masquerade as
     * assessment-level and DuplicateAssessment would clone them onto the copy.
     * Use Category::levels() for those. Mirrors recommendations() and options()
     * above, which filter for the same reason.
     */
    public function levels(): HasMany
    {
        return $this->hasMany(Level::class)->where('type', 'assessment')->orderBy('order');
    }
}
