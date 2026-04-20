<?php

namespace App\Providers;

use App\Models\Client;
use App\Models\Country;
use App\Models\Department;
use App\Models\Employee;
use App\Models\EmployeeType;
use App\Models\NonBillableCategory;
use App\Models\Position;
use App\Models\Project;
use App\Models\ProjectKind;
use App\Models\Service;
use App\Models\Timesheet;
use App\Models\User;
use App\Policies\ClientPolicy;
use App\Policies\CountryPolicy;
use App\Policies\DepartmentPolicy;
use App\Policies\EmployeePolicy;
use App\Policies\EmployeeTypePolicy;
use App\Policies\NonBillableCategoryPolicy;
use App\Policies\PositionPolicy;
use App\Policies\ProjectKindPolicy;
use App\Policies\ProjectPolicy;
use App\Policies\ServicePolicy;
use App\Policies\TimesheetPolicy;
use App\Policies\UserPolicy;
use Illuminate\Foundation\Support\Providers\AuthServiceProvider as ServiceProvider;

class AuthServiceProvider extends ServiceProvider
{
    /**
     * The policy mappings for the application.
     *
     * As new modules ship, register their policies here in dependency
     * order. The legacy mappings (Listing, Booking, Provider, Review,
     * Redemption, Target) were removed when the marketplace project
     * was retired.
     *
     * @var array<class-string, class-string>
     */
    protected $policies = [
        User::class => UserPolicy::class,
        Employee::class => EmployeePolicy::class,
        Project::class => ProjectPolicy::class,
        Client::class => ClientPolicy::class,
        Country::class => CountryPolicy::class,
        Service::class => ServicePolicy::class,
        ProjectKind::class => ProjectKindPolicy::class,
        Department::class => DepartmentPolicy::class,
        Position::class => PositionPolicy::class,
        EmployeeType::class => EmployeeTypePolicy::class,
        Timesheet::class => TimesheetPolicy::class,
        NonBillableCategory::class => NonBillableCategoryPolicy::class,
    ];

    public function boot(): void
    {
        //
    }
}
