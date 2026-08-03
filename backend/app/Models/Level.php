<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Spatie\Activitylog\Support\LogOptions;
use Spatie\Activitylog\Models\Concerns\LogsActivity;

class Level extends Model
{
    use HasFactory, LogsActivity;

    /** The scopes a level can be bound to; each one owns its own set of bands. */
    public const TYPES = ['assessment', 'category', 'skill'];

    /** type => the column holding the owner id for that type. */
    public const OWNER_COLUMNS = [
        'assessment' => 'assessment_id',
        'category'   => 'category_id',
        'skill'      => 'skill_id',
    ];

    protected $fillable = [
        'name_ar', 'name_en', 'description_ar', 'description_en',
        'min_score', 'max_score', 'color', 'order',
        'assessment_id', 'category_id', 'skill_id', 'type',
    ];

    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()->logFillable()->logOnlyDirty()->dontLogEmptyChanges();
    }

    public function assessment(): BelongsTo
    {
        return $this->belongsTo(Assessment::class);
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }

    public function skill(): BelongsTo
    {
        return $this->belongsTo(Skill::class);
    }

    public function questions(): HasMany
    {
        return $this->hasMany(Question::class);
    }

    public function recommendations(): HasMany
    {
        return $this->hasMany(Recommendation::class);
    }

    /**
     * Scope-blind band lookup — kept for callers that have no scope to offer.
     * Prefer the forAssessment/forCategory/forSkill helpers below.
     */
    public static function forScore(int $pct): ?static
    {
        return static::where('min_score', '<=', $pct)
            ->where('max_score', '>=', $pct)
            ->orderBy('min_score')
            ->first();
    }

    public static function forAssessment(?int $assessmentId, int $pct): ?static
    {
        return static::resolve('assessment', $assessmentId, $pct);
    }

    public static function forCategory(?int $categoryId, int $pct): ?static
    {
        return static::resolve('category', $categoryId, $pct);
    }

    public static function forSkill(?int $skillId, int $pct): ?static
    {
        return static::resolve('skill', $skillId, $pct);
    }

    /**
     * Picks the band covering $pct that is closest in scope to ($type, $ownerId).
     *
     * Everything covering the score is fetched once and ranked, so a scope with
     * no bands of its own still falls back to the generic set rather than
     * leaving the score unlabelled:
     *
     *   0 — same type, same owner              (the configured set)
     *   1 — same type, no owner                (bands for every owner of that type)
     *   2 — no owner at all                    (the generic band set)
     *   3 — anything else covering the score   (legacy rows, which are all
     *       assessment_id = 1 on deployed data — keeps pre-scoping results intact)
     */
    private static function resolve(string $type, ?int $ownerId, int $pct): ?static
    {
        $ownerColumn = static::OWNER_COLUMNS[$type];

        return static::where('min_score', '<=', $pct)
            ->where('max_score', '>=', $pct)
            ->orderBy('min_score')
            ->get()
            ->sortBy(function (self $level) use ($type, $ownerColumn, $ownerId) {
                if ($level->type === $type) {
                    if ($ownerId !== null && (int) $level->{$ownerColumn} === $ownerId) {
                        return 0;
                    }

                    if ($level->{$ownerColumn} === null) {
                        return 1;
                    }
                }

                $unscoped = $level->assessment_id === null
                    && $level->category_id === null
                    && $level->skill_id === null;

                return $unscoped ? 2 : 3;
            })
            ->first();
    }
}
