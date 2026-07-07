<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class JourneyPhase extends Model
{
    use HasFactory;

    protected $fillable = [
        'journey_id', 'title_ar', 'title_en', 'order', 'duration_hours', 'is_external',
    ];

    protected function casts(): array
    {
        return [
            'is_external'    => 'boolean',
            'duration_hours' => 'decimal:1',
        ];
    }

    public function journey(): BelongsTo
    {
        return $this->belongsTo(Journey::class);
    }

    public function stations(): HasMany
    {
        return $this->hasMany(JourneyStation::class, 'phase_id')->orderBy('order');
    }

    public function steps(): HasMany
    {
        return $this->hasMany(Activity::class, 'phase_id')->orderBy('order');
    }

    /**
     * Activities attached directly to this phase (no station).
     * Admin-only/documentation — not shown to students, not scored.
     */
    public function activities(): HasMany
    {
        return $this->hasMany(Activity::class, 'phase_id')->whereNull('station_id')->orderBy('order');
    }
}
