<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class GuestPage extends Model
{
    public const IMAGE_DISK = 'public';

    public const IMAGE_DIR = 'guest-page';

    protected $fillable = [
        'title_ar',
        'description_ar',
        'image_path',
    ];

    public static function current(): self
    {
        return static::firstOrCreate([]);
    }
}
