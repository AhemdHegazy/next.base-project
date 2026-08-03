<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;
use Spatie\Activitylog\Support\LogOptions;
use Spatie\Activitylog\Models\Concerns\LogsActivity;

class District extends Model
{
    use HasFactory, LogsActivity;

    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()->logFillable()->logOnlyDirty()->dontLogEmptyChanges();
    }

    protected $fillable = ['area_id', 'name_ar', 'name_en', 'slug'];

    protected static function boot(): void
    {
        parent::boot();
        static::saving(function (District $district) {
            if (empty($district->slug)) {
                // name_en is optional and Arabic transliterates to an empty
                // slug, so fall back to a stable base rather than ''.
                $base = Str::slug($district->name_en ?: $district->name_ar) ?: 'district';
                $slug = $base;
                $i = 1;
                while (static::where('slug', $slug)->where('id', '!=', $district->id ?? 0)->exists()) {
                    $slug = $base . '-' . $i++;
                }
                $district->slug = $slug;
            }
        });
    }

    public function area(): BelongsTo
    {
        return $this->belongsTo(Area::class);
    }
}
