<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('activities', function (Blueprint $table) {
            $table->foreignId('journey_id')->nullable()->after('id')
                ->constrained('journeys')->nullOnDelete();
            $table->foreignId('phase_id')->nullable()->after('journey_id')
                ->constrained('journey_phases')->nullOnDelete();
            $table->foreignId('station_id')->nullable()->after('phase_id')
                ->constrained('journey_stations')->nullOnDelete();
            $table->boolean('is_primary')->default(false)->after('order');
            $table->unsignedTinyInteger('grade_upper')->nullable()->after('is_primary');
            $table->unsignedTinyInteger('grade_lower')->nullable()->after('grade_upper');
            $table->json('config_json')->nullable()->after('grade_lower');
            $table->enum('approval_indicator', ['facilitator_dropdown', 'automated'])
                ->nullable()->after('config_json');
            $table->text('criterion_lower_ar')->nullable()->after('approval_indicator');
            $table->text('criterion_upper_ar')->nullable()->after('criterion_lower_ar');
            $table->boolean('is_active')->default(true)->after('criterion_upper_ar');
        });
    }

    public function down(): void
    {
        Schema::table('activities', function (Blueprint $table) {
            $table->dropForeign(['journey_id']);
            $table->dropForeign(['phase_id']);
            $table->dropForeign(['station_id']);
            $table->dropColumn([
                'journey_id', 'phase_id', 'station_id',
                'is_primary', 'grade_upper', 'grade_lower',
                'config_json', 'approval_indicator',
                'criterion_lower_ar', 'criterion_upper_ar',
                'is_active',
            ]);
        });
    }
};
