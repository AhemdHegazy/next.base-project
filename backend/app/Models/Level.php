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

    protected $fillable = [
        'name_ar', 'name_en', 'description_ar', 'description_en',
        'min_score', 'max_score', 'color', 'order',
        'assessment_id', 'category_id', 'type',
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

    public function questions(): HasMany
    {
        return $this->hasMany(Question::class);
    }

    public function recommendations(): HasMany
    {
        return $this->hasMany(Recommendation::class);
    }

    public static function forScore(int $pct): ?static
    {
        return static::where('min_score', '<=', $pct)
            ->where('max_score', '>=', $pct)
            ->orderBy('min_score')
            ->first();
    }
}
