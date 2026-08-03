<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Collection;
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

    public static function forAssessment(?int $assessmentId, int $points): ?static
    {
        return static::resolve('assessment', $assessmentId, $points);
    }

    public static function forCategory(?int $categoryId, int $points): ?static
    {
        return static::resolve('category', $categoryId, $points);
    }

    public static function forSkill(?int $skillId, int $points): ?static
    {
        return static::resolve('skill', $skillId, $points);
    }

    /**
     * The band covering $points within ($type, $ownerId).
     *
     * $points is RAW EARNED POINTS, not a percentage — see DefaultLevelBands.
     * Resolution never crosses `type`, and never leaves an owner that has bands
     * of its own:
     *
     *   1. the owner's own bands
     *   2. failing that, bands of the same type with no owner
     *   3. failing that, null
     *
     * The previous implementation ranked every band covering the score across
     * all scopes, which was tolerable while every band shared a 0–100 axis.
     * On points the axes differ per scope and that leaks: an assessment scoring
     * 0 would match a domain's 10–23 band, and a skill — which has no bands at
     * all — would match whichever assessment or domain band covered its points.
     * Its last tier ("anything else covering the score") existed to protect
     * pre-scoping rows that were all assessment_id = 1; every row now carries a
     * proper type and owner, so it guarded nothing and has been dropped.
     */
    private static function resolve(string $type, ?int $ownerId, int $points): ?static
    {
        $ownerColumn = static::OWNER_COLUMNS[$type];

        if ($ownerId !== null) {
            $own = static::where('type', $type)
                ->where($ownerColumn, $ownerId)
                ->orderBy('min_score')
                ->get();

            if ($own->isNotEmpty()) {
                return static::pick($own, $points);
            }
        }

        $shared = static::where('type', $type)
            ->whereNull($ownerColumn)
            ->orderBy('min_score')
            ->get();

        return $shared->isEmpty() ? null : static::pick($shared, $points);
    }

    /**
     * The band covering $points, or the nearest one when nothing covers it.
     *
     * A score can fall outside every band legitimately: an abandoned attempt
     * earns 0, which is below the 40 floor, and adding questions after the
     * bands were generated raises the ceiling past 200. Both must still land on
     * a band of their own scope, so out-of-range scores clamp — below the floor
     * takes the lowest band, anything else takes the highest band starting at
     * or below the score (which also lands sensibly inside a gap between two
     * hand-edited bands).
     *
     * @param  Collection<int, static>  $bands  ordered by min_score
     */
    private static function pick(Collection $bands, int $points): static
    {
        foreach ($bands as $band) {
            if ($points >= $band->min_score && $points <= $band->max_score) {
                return $band;
            }
        }

        return $bands->last(fn (self $band) => $band->min_score <= $points) ?? $bands->first();
    }
}
