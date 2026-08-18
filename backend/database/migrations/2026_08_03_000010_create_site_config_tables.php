<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Landing "أرقام تتحدث" cards. Fixed set of four — the section renders a
        // 4-column grid — so rows are seeded here and edited, never created.
        Schema::create('landing_stats', function (Blueprint $table) {
            $table->id();
            $table->string('key')->unique();
            $table->string('label_ar');
            $table->string('label_en')->nullable();
            $table->unsignedInteger('value')->default(0);
            // null = show `value`; otherwise the live count this key resolves to.
            $table->string('auto_source')->nullable();
            $table->string('icon_key')->default('ClipboardList');
            $table->string('color', 9)->default('#38a093');
            $table->unsignedSmallInteger('order')->default(0);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->index(['is_active', 'order']);
        });

        Schema::create('partners', function (Blueprint $table) {
            $table->id();
            $table->string('name_ar');
            $table->string('name_en')->nullable();
            // Either a seeded static asset ("/branding/…") or an uploaded
            // public-disk path; PartnerResource resolves both to a URL.
            $table->string('logo_path');
            $table->string('url')->nullable();
            $table->unsignedSmallInteger('order')->default(0);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->index(['is_active', 'order']);
        });

        // Singleton row holding footer contact details and social links.
        Schema::create('site_settings', function (Blueprint $table) {
            $table->id();

            $table->string('contact_email')->nullable();
            $table->boolean('contact_email_visible')->default(true);

            $table->string('contact_location_ar')->nullable();
            $table->string('contact_location_en')->nullable();
            $table->boolean('contact_location_visible')->default(true);

            $table->string('contact_phone')->nullable();
            $table->boolean('contact_phone_visible')->default(false);

            $table->string('contact_whatsapp')->nullable();
            $table->boolean('contact_whatsapp_visible')->default(false);

            $table->string('social_x_url')->nullable();
            $table->boolean('social_x_visible')->default(false);

            $table->string('social_instagram_url')->nullable();
            $table->boolean('social_instagram_visible')->default(false);

            $table->string('social_linkedin_url')->nullable();
            $table->boolean('social_linkedin_visible')->default(false);

            $table->string('social_youtube_url')->nullable();
            $table->boolean('social_youtube_visible')->default(false);

            $table->timestamps();
        });

        $now = now();

        // Seeded to match what the landing page hardcoded before this feature,
        // so the public page is byte-for-byte unchanged until an admin edits it.
        DB::table('landing_stats')->insert([
            [
                'key' => 'students', 'label_ar' => 'طالب موهوب', 'label_en' => 'Gifted students',
                'value' => 500, 'auto_source' => null, 'icon_key' => 'GraduationCap',
                'color' => '#38a093', 'order' => 1, 'is_active' => true,
                'created_at' => $now, 'updated_at' => $now,
            ],
            [
                'key' => 'schools', 'label_ar' => 'مدرسة مشاركة', 'label_en' => 'Participating schools',
                'value' => 15, 'auto_source' => null, 'icon_key' => 'School',
                'color' => '#e86a4a', 'order' => 2, 'is_active' => true,
                'created_at' => $now, 'updated_at' => $now,
            ],
            [
                'key' => 'areas', 'label_ar' => 'منطقة تعليمية', 'label_en' => 'Educational regions',
                'value' => 13, 'auto_source' => null, 'icon_key' => 'MapPinned',
                'color' => '#f4a361', 'order' => 3, 'is_active' => true,
                'created_at' => $now, 'updated_at' => $now,
            ],
            [
                'key' => 'activities', 'label_ar' => 'نشاط تعليمي', 'label_en' => 'Learning activities',
                'value' => 12, 'auto_source' => null, 'icon_key' => 'ClipboardList',
                'color' => '#38a093', 'order' => 4, 'is_active' => true,
                'created_at' => $now, 'updated_at' => $now,
            ],
        ]);

        $logos = ['logo-2.png', 'logo-5.png', 'logo-6.png', 'logo-7.png', 'logo-8.png', 'logo-9.png'];
        DB::table('partners')->insert(array_map(fn ($logo, $i) => [
            'name_ar'    => 'شريك '.($i + 1),
            'name_en'    => 'Partner '.($i + 1),
            'logo_path'  => '/branding/'.$logo,
            'url'        => null,
            'order'      => $i + 1,
            'is_active'  => true,
            'created_at' => $now,
            'updated_at' => $now,
        ], $logos, array_keys($logos)));

        DB::table('site_settings')->insert([
            'contact_email'              => 'info@futureskills.sa',
            'contact_email_visible'      => true,
            'contact_location_ar'        => 'المملكة العربية السعودية',
            'contact_location_en'        => 'Kingdom of Saudi Arabia',
            'contact_location_visible'   => true,
            'contact_phone'              => null,
            'contact_phone_visible'      => false,
            'contact_whatsapp'           => null,
            'contact_whatsapp_visible'   => false,
            // Placeholders in the old markup pointed at "#", so they start hidden.
            'social_x_visible'           => false,
            'social_instagram_visible'   => false,
            'social_linkedin_visible'    => false,
            'social_youtube_visible'     => false,
            'created_at'                 => $now,
            'updated_at'                 => $now,
        ]);
    }

    public function down(): void
    {
        Schema::dropIfExists('site_settings');
        Schema::dropIfExists('partners');
        Schema::dropIfExists('landing_stats');
    }
};
