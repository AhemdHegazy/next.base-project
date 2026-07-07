<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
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
        static::creating(fn ($m) => $m->slug ??= Str::slug($m->title_en));
    }

    public function categories(): HasMany
    {
        return $this->hasMany(Category::class)->orderBy('order');
    }

    public function assigns(): HasMany
    {
        return $this->hasMany(Assign::class);
    }

    public function recommendations(): HasMany
    {
        return $this->hasMany(Recommendation::class);
    }

    public function options(): HasMany
    {
        return $this->hasMany(Option::class)->orderBy('type')->orderBy('order');
    }

    public function levels(): HasMany
    {
        return $this->hasMany(Level::class)->orderBy('order');
    }
}
