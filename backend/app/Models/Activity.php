<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Activity extends Model
{
    use HasFactory;

    protected $fillable = [
        'station', 'title_ar', 'title_en', 'type', 'modality',
        'duration_hours', 'duration_minutes',
        'min_score', 'max_score', 'rubric_json', 'order',
    ];

    protected function casts(): array
    {
        return ['rubric_json' => 'array'];
    }

    public function grades(): HasMany
    {
        return $this->hasMany(StudentGrade::class);
    }
}
