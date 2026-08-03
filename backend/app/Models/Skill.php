<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;
use Spatie\Activitylog\Support\LogOptions;
use Spatie\Activitylog\Models\Concerns\LogsActivity;

class Skill extends Model
{
    use HasFactory, LogsActivity;

    protected $fillable = [
        'category_id', 'name_ar', 'name_en', 'description_ar', 'description_en',
        'slug', 'icon', 'color',
    ];

    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()->logFillable()->logOnlyDirty()->dontLogEmptyChanges();
    }

    protected static function booted(): void
    {
        static::creating(fn ($m) => $m->slug ??= self::uniqueSlug($m->name_en ?: $m->name_ar));
    }

    /**
     * name_en is optional and Arabic transliterates to an empty slug, so both
     * fall back to a stable base. skills.slug is UNIQUE, so de-duplicate too —
     * otherwise the second Arabic-only skill collides on '' and 500s.
     */
    private static function uniqueSlug(?string $source): string
    {
        $base = Str::slug((string) $source) ?: 'skill';
        $slug = $base;
        $i    = 2;

        while (static::where('slug', $slug)->exists()) {
            $slug = "{$base}-{$i}";
            $i++;
        }

        return $slug;
    }

    /** The skill domain this skill belongs to (المهارات الذهنية / الرقمية / ...). */
    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }

    public function questions(): HasMany
    {
        return $this->hasMany(Question::class);
    }

    public function recommendations(): HasMany
    {
        return $this->hasMany(Recommendation::class);
    }
}
