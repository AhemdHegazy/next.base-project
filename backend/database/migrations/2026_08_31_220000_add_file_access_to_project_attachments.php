<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('project_manager', function (Blueprint $table): void {
            $table->boolean('can_add_files')->default(true);
        });

        Schema::table('project_accountant', function (Blueprint $table): void {
            $table->boolean('can_add_files')->default(true);
        });

        Schema::table('project_attachments', function (Blueprint $table): void {
            $table->boolean('visible_to_managers')->default(true);
            $table->boolean('visible_to_accountants')->default(true);
        });
    }

    public function down(): void
    {
        Schema::table('project_attachments', function (Blueprint $table): void {
            $table->dropColumn(['visible_to_managers', 'visible_to_accountants']);
        });

        Schema::table('project_accountant', function (Blueprint $table): void {
            $table->dropColumn('can_add_files');
        });

        Schema::table('project_manager', function (Blueprint $table): void {
            $table->dropColumn('can_add_files');
        });
    }
};
