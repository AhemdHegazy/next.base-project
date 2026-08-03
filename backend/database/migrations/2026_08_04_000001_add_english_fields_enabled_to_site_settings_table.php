<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * One platform-wide switch for the English inputs. Defaults to true so applying
 * this migration changes nothing until an admin flips it in the settings screen.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('site_settings', function (Blueprint $table) {
            $table->boolean('english_fields_enabled')->default(true)->after('id');
        });
    }

    public function down(): void
    {
        Schema::table('site_settings', function (Blueprint $table) {
            $table->dropColumn('english_fields_enabled');
        });
    }
};
