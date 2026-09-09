<?php

namespace App\Providers;

use App\Services\AccessService;
use App\Services\ManagerScopeService;
use App\Services\PublicHolidayCalendar;
use App\Services\TaskRaciChainService;
use App\Services\WorkingMonthCalculator;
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
        $this->app->singleton(AccessService::class);

        // Same reasoning: TaskResource asks the chain service for the
        // hand-off / terminal TaskStatus on every row it renders, and the
        // kanban board renders up to 100 of them. A singleton makes that
        // two queries per request instead of two hundred.
        $this->app->singleton(TaskRaciChainService::class);

        // Same reasoning as ManagerScopeService: WorkingMonthCalculator
        // memos month summaries, and PublicHolidayCalendar memos a year's
        // holiday rows. A timesheet list classifies many employees against
        // the same handful of months; a fresh instance per injection would
        // throw those memos away. The container is rebuilt every request
        // (no Octane), so this is a per-request cache, not a cross-request
        // one.
        $this->app->singleton(PublicHolidayCalendar::class);
        $this->app->singleton(WorkingMonthCalculator::class);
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
