<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Soft-deleted rows must not reserve unique business keys.
 *
 * MySQL/MariaDB have no partial unique indexes. Pattern:
 *   - Non-FK columns: generated `*_for_unique` = IF(deleted_at IS NULL, col, NULL)
 *   - FK columns: MariaDB (MDEV-31931) rejects generated expressions that
 *     reference FK columns with ON DELETE/UPDATE SET NULL. Use a physical
 *     sentinel column (kept in sync by the model) plus
 *     `*_active_for_unique` = IF(deleted_at IS NULL, 1, NULL), then
 *     UNIQUE(key…, active). Soft-deleted rows get active=NULL and do not collide.
 *
 * Steps are guarded so a partially-applied run (DDL is not transactional)
 * can be resumed cleanly.
 */
return new class extends Migration
{
    private const NO_CLIENT_SENTINEL = '__NO_CLIENT__';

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

        $this->ensureProjectsClientKindVersionUnique();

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

        $this->ensureEmployeesUserIdUnique();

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

        if (Schema::hasColumn('employees', 'user_id_active_for_unique')
            || Schema::hasColumn('employees', 'user_id_for_unique')) {
            Schema::table('employees', function (Blueprint $table): void {
                $table->dropForeign(['user_id']);
            });
            $this->dropIndexIfExists('employees', 'employees_user_id_unique');
            Schema::table('employees', function (Blueprint $table): void {
                if (Schema::hasColumn('employees', 'user_id_for_unique')) {
                    $table->dropColumn('user_id_for_unique');
                }
                if (Schema::hasColumn('employees', 'user_id_active_for_unique')) {
                    $table->dropColumn('user_id_active_for_unique');
                }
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

        // Restore pre-soft-delete uniqueness: physical sentinel + 3-col unique
        // (virtual COALESCE on client_id FK is rejected by modern MariaDB).
        if (Schema::hasColumn('projects', 'projects_active_for_unique')
            || Schema::hasColumn('projects', 'client_id_for_unique')) {
            $this->dropIndexIfExists('projects', 'projects_client_kind_version_unique');

            if (Schema::hasColumn('projects', 'projects_active_for_unique')) {
                Schema::table('projects', function (Blueprint $table): void {
                    $table->dropColumn('projects_active_for_unique');
                });
            }

            $this->ensurePhysicalClientIdForUniqueColumn();

            if (! $this->indexExists('projects', 'projects_client_kind_version_unique')) {
                Schema::table('projects', function (Blueprint $table): void {
                    $table->unique(
                        ['client_id_for_unique', 'project_kind_id', 'version'],
                        'projects_client_kind_version_unique',
                    );
                });
            }
        }

        if (Schema::hasColumn('users', 'email_for_unique')) {
            $this->dropIndexIfExists('users', 'users_email_unique');
            Schema::table('users', function (Blueprint $table): void {
                $table->dropColumn('email_for_unique');
                $table->unique('email', 'users_email_unique');
            });
        }
    }

    /**
     * Soft-delete-aware uniqueness for (client, sector, version).
     *
     * Uses a physical client_id_for_unique sentinel — MariaDB rejects generated
     * columns that reference FK columns with ON DELETE SET NULL (error 1901).
     */
    private function ensureProjectsClientKindVersionUnique(): void
    {
        $hasActive = Schema::hasColumn('projects', 'projects_active_for_unique');
        $hasClient = Schema::hasColumn('projects', 'client_id_for_unique');
        $hasIndex = $this->indexExists('projects', 'projects_client_kind_version_unique');
        $clientIsGenerated = $hasClient && $this->isGeneratedColumn('projects', 'client_id_for_unique');

        if ($hasClient && ! $clientIsGenerated && $hasActive && $hasIndex) {
            return;
        }

        $this->dropIndexIfExists('projects', 'projects_client_kind_version_unique');

        if ($clientIsGenerated) {
            Schema::table('projects', function (Blueprint $table): void {
                $table->dropColumn('client_id_for_unique');
            });
        }

        $this->ensurePhysicalClientIdForUniqueColumn();

        if (! Schema::hasColumn('projects', 'projects_active_for_unique')) {
            Schema::table('projects', function (Blueprint $table): void {
                $table->unsignedTinyInteger('projects_active_for_unique')
                    ->nullable()
                    ->virtualAs('IF(`deleted_at` IS NULL, 1, NULL)')
                    ->after('client_id_for_unique');
            });
        }

        if (! $this->indexExists('projects', 'projects_client_kind_version_unique')) {
            Schema::table('projects', function (Blueprint $table): void {
                $table->unique(
                    ['client_id_for_unique', 'project_kind_id', 'version', 'projects_active_for_unique'],
                    'projects_client_kind_version_unique',
                );
            });
        }
    }

    private function ensurePhysicalClientIdForUniqueColumn(): void
    {
        if (Schema::hasColumn('projects', 'client_id_for_unique')
            && $this->isGeneratedColumn('projects', 'client_id_for_unique')) {
            Schema::table('projects', function (Blueprint $table): void {
                $table->dropColumn('client_id_for_unique');
            });
        }

        if (! Schema::hasColumn('projects', 'client_id_for_unique')) {
            Schema::table('projects', function (Blueprint $table): void {
                $table->string('client_id_for_unique', 36)
                    ->default(self::NO_CLIENT_SENTINEL)
                    ->after('client_id');
            });
        }

        DB::update(
            'UPDATE `projects` SET `client_id_for_unique` = COALESCE(`client_id`, ?)',
            [self::NO_CLIENT_SENTINEL],
        );
    }

    /**
     * Soft-delete-aware uniqueness for employees.user_id (FK → users).
     * Same MariaDB restriction: do not put the FK inside a generated expression.
     */
    private function ensureEmployeesUserIdUnique(): void
    {
        $hasActive = Schema::hasColumn('employees', 'user_id_active_for_unique');
        $hasLegacy = Schema::hasColumn('employees', 'user_id_for_unique');
        $hasIndex = $this->indexExists('employees', 'employees_user_id_unique');

        if ($hasActive && $hasIndex && ! $hasLegacy) {
            return;
        }

        Schema::table('employees', function (Blueprint $table): void {
            $table->dropForeign(['user_id']);
        });

        $this->dropIndexIfExists('employees', 'employees_user_id_unique');

        if ($hasLegacy) {
            Schema::table('employees', function (Blueprint $table): void {
                $table->dropColumn('user_id_for_unique');
            });
        }

        if (! Schema::hasColumn('employees', 'user_id_active_for_unique')) {
            Schema::table('employees', function (Blueprint $table): void {
                $table->unsignedTinyInteger('user_id_active_for_unique')
                    ->nullable()
                    ->virtualAs('IF(`deleted_at` IS NULL, 1, NULL)')
                    ->after('user_id');
            });
        }

        Schema::table('employees', function (Blueprint $table): void {
            $table->unique(
                ['user_id', 'user_id_active_for_unique'],
                'employees_user_id_unique',
            );
            $table->foreign('user_id')
                ->references('id')->on('users')
                ->nullOnDelete();
        });
    }

    private function isGeneratedColumn(string $table, string $column): bool
    {
        $row = DB::selectOne('
            SELECT GENERATION_EXPRESSION AS expr
            FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA = ?
              AND TABLE_NAME = ?
              AND COLUMN_NAME = ?
        ', [Schema::getConnection()->getDatabaseName(), $table, $column]);

        if ($row === null) {
            return false;
        }

        $expr = $row->expr ?? null;

        return is_string($expr) && $expr !== '';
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
};
