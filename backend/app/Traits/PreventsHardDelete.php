<?php

namespace App\Traits;

use Illuminate\Support\Facades\Log;

/**
 * Trait to prevent hard deletes in production.
 * 
 * GLOBAL RULE: Apply this trait to ALL models that should never be hard-deleted.
 * 
 * Usage:
 * use App\Traits\PreventsHardDelete;
 * 
 * class YourModel extends Model
 * {
 *     use SoftDeletes, PreventsHardDelete;
 * }
 */
trait PreventsHardDelete
{
    /**
     * Override forceDelete to prevent accidental hard deletes globally.
     * 
     * GLOBAL RULE: Hard deletes are FORBIDDEN in production.
     * Hard deletes should only be performed via:
     * - Artisan command with explicit confirmation
     * - Super-admin action with explicit confirmation
     * - Data migration scripts with explicit confirmation
     * 
     * @throws \Exception
     */
    public function forceDelete(): bool
    {
        // Prevent hard delete in production unless explicitly allowed
        if (app()->environment('production')) {
            throw new \Exception(
                'Hard delete is not allowed in production. Use soft delete instead. ' .
                'If you need to permanently delete, use an admin command with explicit confirmation.'
            );
        }

        // In non-production, allow but log warning
        Log::warning('Hard delete performed', [
            'model' => static::class,
            'id' => $this->id ?? 'unknown',
            'environment' => app()->environment(),
        ]);

        return parent::forceDelete();
    }
}
