<?php

namespace App\Providers;

use App\Models\Client;
use App\Models\BankAccount;
use App\Models\Country;
use App\Models\Currency;
use App\Models\Invoice;
use App\Models\Department;
use App\Models\Employee;
use App\Models\EmployeeType;
use App\Models\EmployeeLeaveBalance;
use App\Models\LeaveRequest;
use App\Models\LeaveType;
use App\Models\NonBillableCategory;
use App\Models\Position;
use App\Models\PublicHoliday;
use App\Models\Project;
use App\Models\ProjectStatus;
use App\Models\ProjectAttachment;
use App\Models\Task;
use App\Models\TaskStatus;
use App\Models\ProjectAttachmentDeletionRequest;
use App\Models\ProjectPayment;
use App\Models\ProjectKind;
use App\Models\Service;
use App\Models\PayrollPeriod;
use App\Models\SalarySlip;
use App\Models\Timesheet;
use App\Models\User;
use App\Policies\ClientPolicy;
use App\Policies\PayrollPolicy;
use App\Policies\BankAccountPolicy;
use App\Policies\CountryPolicy;
use App\Policies\CurrencyPolicy;
use App\Policies\InvoicePolicy;
use App\Policies\DepartmentPolicy;
use App\Policies\EmployeePolicy;
use App\Policies\EmployeeTypePolicy;
use App\Policies\EmployeeLeaveBalancePolicy;
use App\Policies\LeaveRequestPolicy;
use App\Policies\LeaveTypePolicy;
use App\Policies\NonBillableCategoryPolicy;
use App\Policies\PositionPolicy;
use App\Policies\PublicHolidayPolicy;
use App\Policies\ProjectAttachmentDeletionRequestPolicy;
use App\Policies\ProjectAttachmentPolicy;
use App\Policies\ProjectKindPolicy;
use App\Policies\ProjectPaymentPolicy;
use App\Policies\ProjectPolicy;
use App\Policies\ProjectStatusPolicy;
use App\Policies\ServicePolicy;
use App\Policies\TaskPolicy;
use App\Policies\TaskStatusPolicy;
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
        ProjectStatus::class => ProjectStatusPolicy::class,
        ProjectAttachment::class => ProjectAttachmentPolicy::class,
        ProjectAttachmentDeletionRequest::class => ProjectAttachmentDeletionRequestPolicy::class,
        ProjectPayment::class => ProjectPaymentPolicy::class,
        Client::class => ClientPolicy::class,
        BankAccount::class => BankAccountPolicy::class,
        Country::class => CountryPolicy::class,
        Currency::class => CurrencyPolicy::class,
        Invoice::class => InvoicePolicy::class,
        Service::class => ServicePolicy::class,
        ProjectKind::class => ProjectKindPolicy::class,
        Department::class => DepartmentPolicy::class,
        Position::class => PositionPolicy::class,
        EmployeeType::class => EmployeeTypePolicy::class,
        Timesheet::class => TimesheetPolicy::class,
        NonBillableCategory::class => NonBillableCategoryPolicy::class,
        PayrollPeriod::class => PayrollPolicy::class,
        SalarySlip::class => PayrollPolicy::class,
        Task::class => TaskPolicy::class,
        TaskStatus::class => TaskStatusPolicy::class,
        LeaveType::class => LeaveTypePolicy::class,
        LeaveRequest::class => LeaveRequestPolicy::class,
        EmployeeLeaveBalance::class => EmployeeLeaveBalancePolicy::class,
        PublicHoliday::class => PublicHolidayPolicy::class,
    ];

    public function boot(): void
    {
        //
    }
}
