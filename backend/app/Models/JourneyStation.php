<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class JourneyStation extends Model
{
    use HasFactory;

    protected $fillable = [
        'phase_id', 'title_ar', 'title_en', 'order', 'duration_hours',
    ];

    protected function casts(): array
    {
        return ['duration_hours' => 'decimal:1'];
    }

    public function phase(): BelongsTo
    {
        return $this->belongsTo(JourneyPhase::class, 'phase_id');
    }

    public function steps(): HasMany
    {
        return $this->hasMany(Activity::class, 'station_id')->orderBy('order');
    }
}
