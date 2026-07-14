<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Journey extends Model
{
    use HasFactory;

    protected $fillable = [
        'title_ar', 'title_en', 'description_ar', 'description_en', 'is_active',
        'passport_threshold', 'badge_threshold',
    ];

    protected function casts(): array
    {
        return [
            'is_active'           => 'boolean',
            'passport_threshold'  => 'integer',
            'badge_threshold'     => 'integer',
        ];
    }

    public function phases(): HasMany
    {
        return $this->hasMany(JourneyPhase::class)->orderBy('order');
    }
}
