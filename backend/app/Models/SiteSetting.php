<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Spatie\Activitylog\Models\Concerns\LogsActivity;
use Spatie\Activitylog\Support\LogOptions;

class SiteSetting extends Model
{
    use LogsActivity;

    /** Social platforms the landing footer has icons for. */
    public const SOCIAL_PLATFORMS = ['x', 'instagram', 'linkedin', 'youtube'];

    protected $fillable = [
        'english_fields_enabled',
        'teacher_registration_auto_approve',
        'manager_registration_auto_approve',
        'contact_email',
        'contact_email_visible',
        'contact_location_ar',
        'contact_location_en',
        'contact_location_url',
        'contact_location_visible',
        'contact_phone',
        'contact_phone_visible',
        'contact_whatsapp',
        'contact_whatsapp_visible',
        'social_x_url',
        'social_x_visible',
        'social_instagram_url',
        'social_instagram_visible',
        'social_linkedin_url',
        'social_linkedin_visible',
        'social_youtube_url',
        'social_youtube_visible',
    ];

    protected $casts = [
        'english_fields_enabled'              => 'boolean',
        'teacher_registration_auto_approve'   => 'boolean',
        'manager_registration_auto_approve'   => 'boolean',
        'contact_email_visible'    => 'boolean',
        'contact_location_visible' => 'boolean',
        'contact_phone_visible'    => 'boolean',
        'contact_whatsapp_visible' => 'boolean',
        'social_x_visible'         => 'boolean',
        'social_instagram_visible' => 'boolean',
        'social_linkedin_visible'  => 'boolean',
        'social_youtube_visible'   => 'boolean',
    ];

    /**
     * The one and only settings row, created on demand so a fresh database (or
     * a test using RefreshDatabase) never has to special-case a missing record.
     */
    public static function current(): self
    {
        return static::firstOrCreate([]);
    }

    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()->logFillable()->logOnlyDirty()->dontLogEmptyChanges();
    }
}
