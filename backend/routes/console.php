<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Sweep podcast uploads that were never attached to a workshop. Confined to the audio tmp
// directory — a file a resource references has already been moved out of it.
Schedule::command('workshops:prune-audio-tmp')->dailyAt('03:30');
