<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * 1) Add supporting_resources.type = journey_workshop ("حضور ورشة الرحلة").
 * 2) Retarget seeded "ورش التأهيل" activities from attendance → attendance_workshop.
 */
return new class extends Migration
{
    public function up(): void
    {
        // MySQL enums need a full rewrite to add a value.
        DB::statement("ALTER TABLE supporting_resources MODIFY COLUMN type ENUM(
            'video_youtube','podcast','image','pdf','article','study','link','journey_workshop'
        ) NOT NULL");

        // Existing ورش التأهيل steps become the new workshop-attendance type so
        // students start seeing published journey_workshop materials there.
        DB::table('activities')
            ->where('type', 'attendance')
            ->where('title_ar', 'ورش التأهيل')
            ->update(['type' => 'attendance_workshop']);
    }

    public function down(): void
    {
        DB::table('activities')
            ->where('type', 'attendance_workshop')
            ->update(['type' => 'attendance']);

        DB::table('supporting_resources')
            ->where('type', 'journey_workshop')
            ->update(['type' => 'link']);

        DB::statement("ALTER TABLE supporting_resources MODIFY COLUMN type ENUM(
            'video_youtube','podcast','image','pdf','article','study','link'
        ) NOT NULL");
    }
};
