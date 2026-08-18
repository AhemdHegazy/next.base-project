<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Spatie\Activitylog\Models\Concerns\LogsActivity;
use Spatie\Activitylog\Support\LogOptions;

class LandingStat extends Model
{
    use HasFactory, LogsActivity;

    /** Live counts an admin may bind a card to instead of typing a number. */
    public const AUTO_SOURCES = ['students', 'teachers', 'schools', 'areas', 'activities'];

    /** Whitelisted lucide icons the landing page knows how to render. */
    public const ICONS = [
        'GraduationCap', 'School', 'MapPinned', 'ClipboardList', 'Users', 'Award',
        'BookOpen', 'Trophy', 'Target', 'Sparkles', 'Building2', 'Compass',
    ];

    protected $fillable = [
        'label_ar',
        'label_en',
        'value',
        'auto_source',
        'icon_key',
        'color',
        'order',
        'is_active',
    ];

    protected $casts = [
        'value'     => 'integer',
        'order'     => 'integer',
        'is_active' => 'boolean',
    ];

    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()->logFillable()->logOnlyDirty()->dontLogEmptyChanges();
    }
}
