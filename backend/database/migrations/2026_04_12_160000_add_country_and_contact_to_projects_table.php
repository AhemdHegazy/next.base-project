<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('projects', function (Blueprint $table) {
            $table->uuid('country_id')->nullable()->after('project_kind_id');
            $table->text('address')->nullable()->after('country_id');

            $table->string('contact_person_name', 255)->nullable()->after('address');
            $table->string('contact_person_email', 255)->nullable()->after('contact_person_name');
            $table->string('contact_person_phone', 32)->nullable()->after('contact_person_email');

            $table->foreign('country_id')
                ->references('id')->on('countries')
                ->nullOnDelete();

            $table->index('country_id');
        });
    }

    public function down(): void
    {
        Schema::table('projects', function (Blueprint $table) {
            $table->dropForeign(['country_id']);
            $table->dropColumn([
                'country_id',
                'address',
                'contact_person_name',
                'contact_person_email',
                'contact_person_phone',
            ]);
        });
    }
};
