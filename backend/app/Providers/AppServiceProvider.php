<?php

namespace App\Providers;

use App\Services\ManagerScopeService;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        // Bound as a singleton so its per-user reach memo (see
        // ManagerScopeService::$scopedEmployeeIdsMemo) actually pays off:
        // the container is rebuilt fresh on every request (no Octane in
        // this app), so this is a per-request cache, not a cross-request
        // one — a policy/service resolved later in the SAME request gets
        // the SAME ManagerScopeService instance instead of a fresh one
        // that would re-run the reach query from scratch.
        $this->app->singleton(ManagerScopeService::class);
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // Define gates for role-based access
        Gate::define('admin', function ($user) {
            return $user->isAdmin();
        });
    }
}
