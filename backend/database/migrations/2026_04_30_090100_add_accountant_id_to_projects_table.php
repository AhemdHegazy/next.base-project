<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Add the `accountant_id` FK on `projects`.
     *
     * One accountant per project (single FK, not a pivot). Defaults to
     * the oldest accountant user at create time — that lookup lives in
     * `ProjectService::createProject`. `nullOnDelete` so removing an
     * accountant user doesn't archive their projects; an admin then
     * reassigns from the project form.
     *
     * Indexed because `ProjectController::index` filters every list
     * response by it for the accountant scope.
     */
    public function up(): void
    {
        Schema::table('projects', function (Blueprint $table): void {
            $table->uuid('accountant_id')->nullable()->after('project_manager_id');

            $table->foreign('accountant_id')
                ->references('id')
                ->on('users')
                ->nullOnDelete();

            $table->index('accountant_id');
        });
    }

    public function down(): void
    {
        Schema::table('projects', function (Blueprint $table): void {
            $table->dropForeign(['accountant_id']);
            $table->dropIndex(['accountant_id']);
            $table->dropColumn('accountant_id');
        });
    }
};
