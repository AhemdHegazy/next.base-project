<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Soft-deleted rows must not reserve unique business keys.
 *
 * MySQL has no partial unique indexes, so each key becomes a generated
 * column that is NULL when `deleted_at` is set (MySQL allows many NULLs
 * in a UNIQUE index). Active rows keep the real value and stay unique.
 *
 * When restore ships later: restore must re-check these keys and refuse
 * (or require the admin to change them) if an active row already owns them.
 *
 * Steps are guarded so a partially-applied run (MySQL DDL is not
 * transactional) can be resumed cleanly.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('users', 'email_for_unique')) {
            $this->dropIndexIfExists('users', 'users_email_unique');

            Schema::table('users', function (Blueprint $table): void {
                $table->string('email_for_unique')
                    ->virtualAs('IF(`deleted_at` IS NULL, `email`, NULL)')
                    ->after('email');
                $table->unique('email_for_unique', 'users_email_unique');
            });
        }

        if (! Schema::hasColumn('projects', 'code_for_unique')) {
            $this->dropIndexIfExists('projects', 'projects_code_unique');

            Schema::table('projects', function (Blueprint $table): void {
                $table->string('code_for_unique', 64)
                    ->virtualAs('IF(`deleted_at` IS NULL, `code`, NULL)')
                    ->after('code');
                $table->unique('code_for_unique', 'projects_code_unique');
            });
        }

        // Replace the always-on sentinel with a soft-delete-aware one when
        // the old formula is still in place (no code_for_unique yet was the
        // first-run marker; once code_for_unique exists we only recreate
        // client_id_for_unique if it is missing after a partial failure).
        if (Schema::hasColumn('projects', 'client_id_for_unique') && ! $this->indexExists('projects', 'projects_client_kind_version_unique')) {
            Schema::table('projects', function (Blueprint $table): void {
                $table->dropColumn('client_id_for_unique');
            });
        }

        // Detect the pre-soft-delete formula by checking whether an active
        // soft-deleted row would still occupy the index. Safer approach:
        // if code_for_unique already exists AND client_id_for_unique exists,
        // assume client formula was already replaced on the same successful
        // projects block. Only rebuild client_id_for_unique when missing.
        if (! Schema::hasColumn('projects', 'client_id_for_unique')) {
            Schema::table('projects', function (Blueprint $table): void {
                $table->string('client_id_for_unique', 36)
                    ->virtualAs("IF(`deleted_at` IS NULL, COALESCE(`client_id`, '__NO_CLIENT__'), NULL)")
                    ->after('client_id');
                $table->unique(
                    ['client_id_for_unique', 'project_kind_id', 'version'],
                    'projects_client_kind_version_unique',
                );
            });
        } elseif ($this->projectsClientUniqueNeedsSoftDeleteFix()) {
            $this->dropIndexIfExists('projects', 'projects_client_kind_version_unique');
            Schema::table('projects', function (Blueprint $table): void {
                $table->dropColumn('client_id_for_unique');
            });
            Schema::table('projects', function (Blueprint $table): void {
                $table->string('client_id_for_unique', 36)
                    ->virtualAs("IF(`deleted_at` IS NULL, COALESCE(`client_id`, '__NO_CLIENT__'), NULL)")
                    ->after('client_id');
                $table->unique(
                    ['client_id_for_unique', 'project_kind_id', 'version'],
                    'projects_client_kind_version_unique',
                );
            });
        }

        if (! Schema::hasColumn('employees', 'employee_code_for_unique')) {
            $this->dropIndexIfExists('employees', 'employees_employee_code_unique');

            Schema::table('employees', function (Blueprint $table): void {
                $table->string('employee_code_for_unique', 32)
                    ->virtualAs('IF(`deleted_at` IS NULL, `employee_code`, NULL)')
                    ->after('employee_code');
                $table->unique('employee_code_for_unique', 'employees_employee_code_unique');
            });
        }

        if (! Schema::hasColumn('employees', 'national_id_for_unique')) {
            $this->dropIndexIfExists('employees', 'employees_national_id_unique');

            Schema::table('employees', function (Blueprint $table): void {
                $table->string('national_id_for_unique', 32)
                    ->nullable()
                    ->virtualAs('IF(`deleted_at` IS NULL, `national_id`, NULL)')
                    ->after('national_id');
                $table->unique('national_id_for_unique', 'employees_national_id_unique');
            });
        }

        if (! Schema::hasColumn('employees', 'user_id_for_unique')) {
            // The FK on user_id uses the unique index; drop FK → unique → rebuild.
            Schema::table('employees', function (Blueprint $table): void {
                $table->dropForeign(['user_id']);
            });

            $this->dropIndexIfExists('employees', 'employees_user_id_unique');

            Schema::table('employees', function (Blueprint $table): void {
                $table->char('user_id_for_unique', 36)
                    ->nullable()
                    ->virtualAs('IF(`deleted_at` IS NULL, `user_id`, NULL)')
                    ->after('user_id');
                $table->unique('user_id_for_unique', 'employees_user_id_unique');

                $table->foreign('user_id')
                    ->references('id')->on('users')
                    ->nullOnDelete();
            });
        }

        if (! Schema::hasColumn('leave_types', 'code_for_unique')) {
            $this->dropIndexIfExists('leave_types', 'leave_types_code_unique');

            Schema::table('leave_types', function (Blueprint $table): void {
                $table->string('code_for_unique', 32)
                    ->virtualAs('IF(`deleted_at` IS NULL, `code`, NULL)')
                    ->after('code');
                $table->unique('code_for_unique', 'leave_types_code_unique');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('leave_types', 'code_for_unique')) {
            $this->dropIndexIfExists('leave_types', 'leave_types_code_unique');
            Schema::table('leave_types', function (Blueprint $table): void {
                $table->dropColumn('code_for_unique');
                $table->unique('code', 'leave_types_code_unique');
            });
        }

        if (Schema::hasColumn('employees', 'user_id_for_unique')) {
            Schema::table('employees', function (Blueprint $table): void {
                $table->dropForeign(['user_id']);
            });
            $this->dropIndexIfExists('employees', 'employees_user_id_unique');
            Schema::table('employees', function (Blueprint $table): void {
                $table->dropColumn('user_id_for_unique');
                $table->unique('user_id', 'employees_user_id_unique');
                $table->foreign('user_id')
                    ->references('id')->on('users')
                    ->nullOnDelete();
            });
        }

        if (Schema::hasColumn('employees', 'national_id_for_unique')) {
            $this->dropIndexIfExists('employees', 'employees_national_id_unique');
            Schema::table('employees', function (Blueprint $table): void {
                $table->dropColumn('national_id_for_unique');
                $table->unique('national_id', 'employees_national_id_unique');
            });
        }

        if (Schema::hasColumn('employees', 'employee_code_for_unique')) {
            $this->dropIndexIfExists('employees', 'employees_employee_code_unique');
            Schema::table('employees', function (Blueprint $table): void {
                $table->dropColumn('employee_code_for_unique');
                $table->unique('employee_code', 'employees_employee_code_unique');
            });
        }

        if (Schema::hasColumn('projects', 'code_for_unique')) {
            $this->dropIndexIfExists('projects', 'projects_code_unique');
            Schema::table('projects', function (Blueprint $table): void {
                $table->dropColumn('code_for_unique');
                $table->unique('code', 'projects_code_unique');
            });
        }

        if (Schema::hasColumn('projects', 'client_id_for_unique')) {
            $this->dropIndexIfExists('projects', 'projects_client_kind_version_unique');
            Schema::table('projects', function (Blueprint $table): void {
                $table->dropColumn('client_id_for_unique');
            });
            Schema::table('projects', function (Blueprint $table): void {
                $table->string('client_id_for_unique', 36)
                    ->virtualAs("COALESCE(`client_id`, '__NO_CLIENT__')")
                    ->after('client_id');
                $table->unique(
                    ['client_id_for_unique', 'project_kind_id', 'version'],
                    'projects_client_kind_version_unique',
                );
            });
        }

        if (Schema::hasColumn('users', 'email_for_unique')) {
            $this->dropIndexIfExists('users', 'users_email_unique');
            Schema::table('users', function (Blueprint $table): void {
                $table->dropColumn('email_for_unique');
                $table->unique('email', 'users_email_unique');
            });
        }
    }

    private function indexExists(string $table, string $index): bool
    {
        $database = Schema::getConnection()->getDatabaseName();

        return DB::table('information_schema.statistics')
            ->where('table_schema', $database)
            ->where('table_name', $table)
            ->where('index_name', $index)
            ->exists();
    }

    private function dropIndexIfExists(string $table, string $index): void
    {
        if (! $this->indexExists($table, $index)) {
            return;
        }

        Schema::table($table, function (Blueprint $blueprint) use ($index): void {
            $blueprint->dropUnique($index);
        });
    }

    /**
     * True when client_id_for_unique still uses the old COALESCE-only formula
     * (soft-deleted rows still get a non-NULL sentinel).
     */
    private function projectsClientUniqueNeedsSoftDeleteFix(): bool
    {
        $row = DB::selectOne("
            SELECT GENERATION_EXPRESSION AS expr
            FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA = ?
              AND TABLE_NAME = 'projects'
              AND COLUMN_NAME = 'client_id_for_unique'
        ", [Schema::getConnection()->getDatabaseName()]);

        if ($row === null || ! isset($row->expr)) {
            return false;
        }

        return ! str_contains(strtolower((string) $row->expr), 'deleted_at');
    }
};
