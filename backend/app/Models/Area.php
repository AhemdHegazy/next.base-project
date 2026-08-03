<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;
use Spatie\Activitylog\Support\LogOptions;
use Spatie\Activitylog\Models\Concerns\LogsActivity;

class Area extends Model
{
    use HasFactory, LogsActivity;

    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()->logFillable()->logOnlyDirty()->dontLogEmptyChanges();
    }

    protected $fillable = ['name_ar', 'name_en', 'slug'];

    protected static function boot(): void
    {
        parent::boot();
        static::saving(function (Area $area) {
            if (empty($area->slug)) {
                // name_en is optional and Arabic transliterates to an empty
                // slug, so fall back to a stable base rather than ''.
                $base = Str::slug($area->name_en ?: $area->name_ar) ?: 'area';
                $slug = $base;
                $i = 1;
                while (static::where('slug', $slug)->where('id', '!=', $area->id ?? 0)->exists()) {
                    $slug = $base . '-' . $i++;
                }
                $area->slug = $slug;
            }
        });
    }

    public function departments(): HasMany
    {
        return $this->hasMany(Department::class);
    }

    public function districts(): HasMany
    {
        return $this->hasMany(District::class);
    }

    public function schools(): HasMany
    {
        return $this->hasMany(School::class);
    }

    public function users(): HasMany
    {
        return $this->hasMany(User::class);
    }
}
