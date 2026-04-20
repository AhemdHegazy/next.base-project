<?php

namespace App\Services;

use App\Models\FeatureFlag;
use App\Models\User;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\Cache;
use RuntimeException;

/**
 * Read + write API for the feature_flags table.
 *
 * `isEnabled()` is the hot path — it's called from `EnsureFeatureEnabled`
 * middleware on every gated request, so it caches for 60 s. Toggling
 * always flushes the cache so the rest of the system reacts instantly.
 *
 * Disabling an `is_core` flag is rejected at this layer (not just in
 * the controller) so an admin couldn't accidentally turn off
 * `employees` even by hitting the API directly with curl.
 */
class FeatureFlagService
{
    /** Cache TTL in seconds. Long enough to amortise reads, short enough that toggles propagate fast. */
    private const CACHE_TTL = 60;

    /** Single cache key — we cache the full map, not per-flag, to avoid cache stampedes. */
    private const CACHE_KEY = 'feature_flags:map';

    /**
     * Hot path. Returns false if the flag does not exist (fail-closed).
     *
     * Fail-closed is intentional: a typo in `feature:emloyees` should
     * 503 the request, not silently let it through.
     */
    public function isEnabled(string $key): bool
    {
        return $this->map()[$key] ?? false;
    }

    /**
     * @return array<string, bool> map of `key => is_enabled`
     */
    public function map(): array
    {
        return Cache::remember(self::CACHE_KEY, self::CACHE_TTL, function (): array {
            return FeatureFlag::query()
                ->pluck('is_enabled', 'key')
                ->map(fn ($enabled) => (bool) $enabled)
                ->all();
        });
    }

    /** Full ordered list for the admin settings page. */
    public function all(): Collection
    {
        return FeatureFlag::query()
            ->orderBy('category')
            ->orderBy('name')
            ->get();
    }

    public function enable(string $key, User $admin): FeatureFlag
    {
        $flag = $this->find($key);

        $flag->update([
            'is_enabled' => true,
            'updated_by' => $admin->id,
        ]);

        $this->flush();

        return $flag->fresh();
    }

    public function disable(string $key, User $admin): FeatureFlag
    {
        $flag = $this->find($key);

        if ($flag->is_core) {
            throw new RuntimeException(
                "Feature '{$key}' is a core flag and cannot be disabled."
            );
        }

        $flag->update([
            'is_enabled' => false,
            'updated_by' => $admin->id,
        ]);

        $this->flush();

        return $flag->fresh();
    }

    /** Clear the 60-second cache. Called automatically on enable/disable. */
    public function flush(): void
    {
        Cache::forget(self::CACHE_KEY);
    }

    private function find(string $key): FeatureFlag
    {
        return FeatureFlag::byKey($key)->firstOrFail();
    }
}
