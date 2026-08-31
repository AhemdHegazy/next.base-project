<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('project_attachment_viewers', function (Blueprint $table): void {
            $table->uuid('attachment_id');
            $table->uuid('user_id');
            $table->timestamps();

            $table->primary(['attachment_id', 'user_id']);
            $table->foreign('attachment_id')
                ->references('id')
                ->on('project_attachments')
                ->cascadeOnDelete();
            $table->foreign('user_id')
                ->references('id')
                ->on('users')
                ->cascadeOnDelete();
            $table->index('user_id');
        });

        $now = now();

        DB::table('project_attachments')
            ->orderBy('id')
            ->chunkById(200, function ($attachments) use ($now): void {
                $projectIds = $attachments->pluck('project_id')->unique()->all();
                if ($projectIds === []) {
                    return;
                }

                $managersByProject = DB::table('project_manager')
                    ->join('employees', 'employees.id', '=', 'project_manager.employee_id')
                    ->whereIn('project_manager.project_id', $projectIds)
                    ->whereNotNull('employees.user_id')
                    ->get(['project_manager.project_id', 'employees.user_id'])
                    ->groupBy('project_id');

                $accountantsByProject = DB::table('project_accountant')
                    ->whereIn('project_id', $projectIds)
                    ->get(['project_id', 'user_id'])
                    ->groupBy('project_id');

                $payload = [];

                foreach ($attachments as $attachment) {
                    $userIds = collect();

                    if ($attachment->visible_to_managers) {
                        $userIds = $userIds->merge(
                            collect($managersByProject->get($attachment->project_id))->pluck('user_id')
                        );
                    }

                    if ($attachment->visible_to_accountants) {
                        $userIds = $userIds->merge(
                            collect($accountantsByProject->get($attachment->project_id))->pluck('user_id')
                        );
                    }

                    foreach ($userIds->unique()->filter() as $userId) {
                        $payload[] = [
                            'attachment_id' => $attachment->id,
                            'user_id' => $userId,
                            'created_at' => $now,
                            'updated_at' => $now,
                        ];
                    }
                }

                if ($payload !== []) {
                    DB::table('project_attachment_viewers')->insertOrIgnore($payload);
                }
            });

        Schema::table('project_attachments', function (Blueprint $table): void {
            $table->dropColumn(['visible_to_managers', 'visible_to_accountants']);
        });
    }

    public function down(): void
    {
        Schema::table('project_attachments', function (Blueprint $table): void {
            $table->boolean('visible_to_managers')->default(true);
            $table->boolean('visible_to_accountants')->default(true);
        });

        DB::table('project_attachments')->update([
            'visible_to_managers' => false,
            'visible_to_accountants' => false,
        ]);

        $managerAttachmentIds = DB::table('project_attachment_viewers')
            ->join('users', 'users.id', '=', 'project_attachment_viewers.user_id')
            ->where('users.role', 'manager')
            ->pluck('project_attachment_viewers.attachment_id')
            ->unique()
            ->all();

        if ($managerAttachmentIds !== []) {
            DB::table('project_attachments')
                ->whereIn('id', $managerAttachmentIds)
                ->update(['visible_to_managers' => true]);
        }

        $accountantAttachmentIds = DB::table('project_attachment_viewers')
            ->join('users', 'users.id', '=', 'project_attachment_viewers.user_id')
            ->where('users.role', 'accountant')
            ->pluck('project_attachment_viewers.attachment_id')
            ->unique()
            ->all();

        if ($accountantAttachmentIds !== []) {
            DB::table('project_attachments')
                ->whereIn('id', $accountantAttachmentIds)
                ->update(['visible_to_accountants' => true]);
        }

        Schema::dropIfExists('project_attachment_viewers');
    }
};
