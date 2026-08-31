import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { BreadcrumbProvider } from "@/contexts/BreadcrumbContext";
import { AuthRouteGuard } from "@/components/AuthRouteGuard";
import { ImpersonationBanner } from "@/components/common/ImpersonationBanner";
import { SEO } from "@/components/SEO";

import Auth from "./pages/Auth";
import LandingPage from "./pages/Landing";
import ResetPassword from "./pages/ResetPassword";
import VerifyPhone from "./pages/VerifyPhone";
import NotFound from "./pages/NotFound";
import DisabledModulePage from "./pages/DisabledModule";
import MyProfilePage, { AdminMyProfilePage, AccountantMyProfilePage } from "./pages/MyProfile";

// Phase 1 — Projects reference tables (settings CRUD)
import ClientsListPage from "./pages/admin/clients/ClientsList";
import ClientFormPage from "./pages/admin/clients/ClientForm";
import ClientDetailPage from "./pages/admin/clients/ClientDetail";
import CatalogSettingsPage from "./pages/admin/settings/Catalog";
import ServicesSettingsPage from "./pages/admin/settings/Services";
import ProjectKindsSettingsPage from "./pages/admin/settings/ProjectKinds";
import CountriesSettingsPage from "./pages/admin/settings/Countries";

// Phase 1 — HR reference tables (settings CRUD)
import DepartmentsSettingsPage from "./pages/admin/settings/Departments";
import PositionsSettingsPage from "./pages/admin/settings/Positions";
import EmployeeTypesSettingsPage from "./pages/admin/settings/EmployeeTypes";

// Admin pages
import AdminLogin from "./pages/admin/Login";
import AdminDashboard from "./pages/admin/Dashboard";
import AdminUsers from "./pages/admin/Users";
import AdminNewUser from "./pages/admin/NewUser";
import AdminUsersPage from "./pages/admin/AdminUsers";
import NewAdminUser from "./pages/admin/NewAdminUser";
import ModulesSettingsPage from "./pages/admin/settings/Modules";
import AccessSettingsPage from "./pages/admin/settings/Access";
import WorkRulesSettingsPage, { AccountantWorkRulesPage } from "./pages/admin/settings/WorkRules";
import CurrenciesSettingsPage from "./pages/admin/settings/Currencies";
import BankAccountsSettingsPage from "./pages/admin/settings/BankAccounts";
import InvoiceBrandingSettingsPage from "./pages/admin/settings/InvoiceBranding";

// Phase 1 — Employee Management
import EmployeesListPage from "./pages/admin/employees/EmployeesList";
import EmployeeFormPage from "./pages/admin/employees/EmployeeForm";
import EmployeeDetailPage from "./pages/admin/employees/EmployeeDetail";

// Phase 1 — Projects (minimum CRUD on the Phase 2 project table)
import ProjectsListPage from "./pages/admin/projects/ProjectsList";
import ProjectFormPage from "./pages/admin/projects/ProjectForm";
import ProjectDetailPage from "./pages/admin/projects/ProjectDetail";

// Phase 2 — Time Tracking reference tables
import NonBillableCategoriesSettingsPage from "./pages/admin/settings/NonBillableCategories";

// Phase 2 — Time Tracking
import MyTimesheetsPage from "./pages/timesheets/MyTimesheets";
import TimesheetGridPage, { AdminTimesheetGridPage } from "./pages/timesheets/TimesheetGrid";
import AdminTimesheetsListPage from "./pages/admin/timesheets/AdminTimesheetsList";
import MonthlySummaryPage from "./pages/admin/timesheets/MonthlySummary";

// Reporting module
import TimeTrackingReportPage from "./pages/admin/reports/TimeTrackingReport";
import InvoicingReportPage, { AccountantInvoicingReportPage } from "./pages/admin/reports/InvoicingReport";

// Phase 8 — Tasks
import TasksPage, { UserTasksPage } from "./pages/admin/tasks/index";
import TaskStatusesPage from "./pages/admin/task-statuses/index";
import ProjectStatusesPage from "./pages/admin/project-statuses/index";

// Phase 4 — Leave Management
import MyLeavePage from "./pages/leave/MyLeave";
import LeaveRequestFormPage from "./pages/leave/LeaveRequestForm";
import MyLeaveRequestsPage from "./pages/leave/MyLeaveRequests";
import LeaveRequestDetailPage from "./pages/leave/LeaveRequestDetail";
import LeaveCalendarPage from "./pages/leave/LeaveCalendarPage";
import AdminLeaveRequestsPage from "./pages/admin/leave/AdminLeaveRequests";
import LeaveApprovalsPage from "./pages/admin/leave/LeaveApprovals";
import LeaveTypesAdminPage from "./pages/admin/leave/LeaveTypesAdmin";
import LeaveBalancesAdminPage from "./pages/admin/leave/LeaveBalancesAdmin";
import PublicHolidaysAdminPage from "./pages/admin/leave/PublicHolidaysAdmin";

// Payroll module
import PayrollPeriodsListPage from "./pages/admin/payroll/PayrollPeriodsList";
import PayrollPeriodDetailPage from "./pages/admin/payroll/PayrollPeriodDetail";
import SalarySlipDetailPage from "./pages/admin/payroll/SalarySlipDetail";
import PayrollBreakdownPage from "./pages/admin/payroll/PayrollBreakdownView";

import { AdminRouteGuard } from "@/components/admin/AdminRouteGuard";
import { AccountantRouteGuard } from "@/components/AccountantRouteGuard";
import { FeatureRoute } from "@/components/common/FeatureRoute";
import { PermissionRoute } from "@/components/common/PermissionRoute";

// Accountant shell
import AccountantDashboard from "./pages/accountant/Dashboard";
import AccountantProjectsList from "./pages/accountant/projects/AccountantProjectsList";
import AccountantProjectDetail from "./pages/accountant/projects/AccountantProjectDetail";

// Admin deletion requests
import DeletionRequestsListPage from "./pages/admin/deletion-requests/DeletionRequestsList";
import DeletionRequestDetailPage from "./pages/admin/deletion-requests/DeletionRequestDetail";

// In-app documentation (`/docs`) — bilingual, role-aware, theme-aware.
import DocsHome from "./pages/docs/DocsHome";
import DocsPageView from "./pages/docs/DocsPageView";
import { DocsRouteGuard } from "@/components/docs/DocsRouteGuard";

// Configure React Query with proper caching to prevent duplicate requests.
//
// `refetchOnMount` intentionally stays at its default (`true`). That does
// NOT mean "always refetch on mount" — it means "refetch on mount only if
// the query is stale". A query becomes stale either when `staleTime`
// elapses or when a mutation explicitly invalidates it. If this option
// is forced to `false`, invalidation becomes inert for any query that's
// currently unmounted: when the user navigates back to that page the
// cached (now stale) data is served and `invalidateQueries` silently
// does nothing. That's how the "save hours → navigate to /timesheets →
// see old total → needs Ctrl+Shift+R" bug happened. Leave it alone.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000, // 5 minutes — data is considered fresh within this window
      gcTime: 10 * 60 * 1000, // 10 minutes (formerly cacheTime)
      refetchOnWindowFocus: false, // Don't refetch on window focus
      refetchOnReconnect: false, // Don't refetch on reconnect
      retry: 1, // Only retry once on failure
    },
  },
});

const App = () => (
  <QueryClientProvider client={queryClient}>
    <ThemeProvider>
      <TooltipProvider>
        <BrowserRouter>
          <AuthProvider>
          <BreadcrumbProvider>
          <ImpersonationBanner />
          <SEO />
          <Toaster />
          <Sonner />
          <Routes>
            {/* Public landing page — login CTAs for manager/admin + employee. */}
            <Route path="/" element={<LandingPage />} />
            {/* Auth routes */}
            <Route path="/auth" element={<AuthRouteGuard><Auth /></AuthRouteGuard>} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/verify-phone" element={<VerifyPhone />} />

            {/* Admin Routes */}
            <Route path="/admin/login" element={<AdminLogin />} />
            {/* Manager login is unified into /auth — redirect any bookmarked links. */}
            <Route path="/manager/login" element={<Navigate to="/auth" replace />} />
            <Route path="/admin" element={<AdminRouteGuard><AdminDashboard /></AdminRouteGuard>} />
            <Route path="/admin/users" element={<AdminRouteGuard><AdminUsers /></AdminRouteGuard>} />
            <Route path="/admin/users/new" element={<AdminRouteGuard><AdminNewUser /></AdminRouteGuard>} />
            <Route path="/admin/admin-users" element={<AdminRouteGuard><AdminUsersPage /></AdminRouteGuard>} />
            <Route path="/admin/admin-users/new" element={<AdminRouteGuard><NewAdminUser /></AdminRouteGuard>} />

            {/* Phase 1 — Employee Management
                Routes are gated by the `employees` feature flag. Disabling the
                flag from Settings → Modules redirects /admin/employees/* to
                the /disabled-module page. */}
            <Route
              path="/admin/employees"
              element={
                <AdminRouteGuard allowedRoles={['admin', 'manager']}>
                  <FeatureRoute flag="employees">
                    <PermissionRoute permission="employees.view" skipRoles={['manager']}>
                      <EmployeesListPage />
                    </PermissionRoute>
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/admin/employees/new"
              element={
                // EmployeePolicy::create() is hasExactRole('admin')-only —
                // managers never get a "new employee" ability (no reach to
                // scope a not-yet-created record against). Admin-only.
                <AdminRouteGuard allowedRoles={['admin']}>
                  <FeatureRoute flag="employees">
                    <PermissionRoute permission="employees.view">
                      <EmployeeFormPage />
                    </PermissionRoute>
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/admin/employees/:id"
              element={
                <AdminRouteGuard allowedRoles={['admin', 'manager']}>
                  <FeatureRoute flag="employees">
                    <PermissionRoute permission="employees.view" skipRoles={['manager']}>
                      <EmployeeDetailPage />
                    </PermissionRoute>
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/admin/employees/:id/edit"
              element={
                <AdminRouteGuard allowedRoles={['admin', 'manager']}>
                  <FeatureRoute flag="employees">
                    <PermissionRoute permission="employees.view" skipRoles={['manager']}>
                      <EmployeeFormPage />
                    </PermissionRoute>
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />

            {/* Phase 1 (extension) — Projects
                Minimum CRUD on the 8-column projects table. Gated by
                the `projects` feature flag so it can be hidden without
                a deploy. List/detail routes are open to managers; create/edit
                form routes are admin-only at `/admin/...` but managers use
                the mirrored `/manager/projects/new` and `/:id/edit` routes. */}
            <Route
              path="/admin/projects"
              element={
                <AdminRouteGuard allowedRoles={['admin', 'manager']}>
                  <FeatureRoute flag="projects">
                    <ProjectsListPage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/admin/projects/new"
              element={
                <AdminRouteGuard allowedRoles={['admin']}>
                  <FeatureRoute flag="projects">
                    <ProjectFormPage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/admin/projects/:id"
              element={
                <AdminRouteGuard allowedRoles={['admin', 'manager']}>
                  <FeatureRoute flag="projects">
                    <ProjectDetailPage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/admin/projects/:id/edit"
              element={
                <AdminRouteGuard allowedRoles={['admin']}>
                  <FeatureRoute flag="projects">
                    <ProjectFormPage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />

            {/* Phase 1 — Clients CRUD (reference table for projects) */}
            <Route
              path="/admin/clients"
              element={
                <AdminRouteGuard allowedRoles={['admin', 'manager']}>
                  <FeatureRoute flag="projects">
                    <ClientsListPage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/admin/clients/new"
              element={
                <AdminRouteGuard allowedRoles={['admin']}>
                  <FeatureRoute flag="projects">
                    <ClientFormPage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/admin/clients/:id"
              element={
                <AdminRouteGuard allowedRoles={['admin', 'manager']}>
                  <FeatureRoute flag="projects">
                    <ClientDetailPage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/admin/clients/:id/edit"
              element={
                <AdminRouteGuard allowedRoles={['admin']}>
                  <FeatureRoute flag="projects">
                    <ClientFormPage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />

            {/* Admin → Settings → Catalog (Services + Project Kinds combined) */}
            <Route
              path="/admin/settings/catalog"
              element={
                <AdminRouteGuard allowedRoles={['admin']}>
                  <FeatureRoute flag="projects">
                    <CatalogSettingsPage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />

            {/* Project Management → Services (dedicated page) */}
            <Route
              path="/admin/services"
              element={
                <AdminRouteGuard allowedRoles={['admin']}>
                  <FeatureRoute flag="projects">
                    <ServicesSettingsPage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />

            {/* Project Management → Project Kinds (dedicated page) */}
            <Route
              path="/admin/project-kinds"
              element={
                <AdminRouteGuard allowedRoles={['admin']}>
                  <FeatureRoute flag="projects">
                    <ProjectKindsSettingsPage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />

            {/* Project Management → Countries (dedicated page) */}
            <Route
              path="/admin/countries"
              element={
                <AdminRouteGuard allowedRoles={['admin']}>
                  <FeatureRoute flag="projects">
                    <CountriesSettingsPage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />

            {/* Employee Management → Departments */}
            <Route
              path="/admin/departments"
              element={
                <AdminRouteGuard allowedRoles={['admin']}>
                  <FeatureRoute flag="employees">
                    <DepartmentsSettingsPage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />

            {/* Employee Management → Positions */}
            <Route
              path="/admin/positions"
              element={
                <AdminRouteGuard allowedRoles={['admin']}>
                  <FeatureRoute flag="employees">
                    <PositionsSettingsPage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />

            {/* Employee Management → Employment Types */}
            <Route
              path="/admin/employee-types"
              element={
                <AdminRouteGuard allowedRoles={['admin']}>
                  <FeatureRoute flag="employees">
                    <EmployeeTypesSettingsPage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />

            {/* Admin → Settings → Modules (feature flag toggles) */}
            <Route
              path="/admin/settings/modules"
              element={<AdminRouteGuard><ModulesSettingsPage /></AdminRouteGuard>}
            />
            <Route
              path="/admin/settings/access"
              element={<AdminRouteGuard><AccessSettingsPage /></AdminRouteGuard>}
            />

            {/* Admin → Settings → Work Rules (hours/day, days/month, OT multiplier) */}
            <Route
              path="/admin/settings/work-rules"
              element={<AdminRouteGuard><WorkRulesSettingsPage /></AdminRouteGuard>}
            />

            {/* Invoicing settings — admin + accountant */}
            <Route
              path="/admin/settings/currencies"
              element={
                <AdminRouteGuard allowedRoles={['admin']}>
                  <FeatureRoute flag="invoicing">
                    <CurrenciesSettingsPage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/admin/settings/bank-accounts"
              element={
                <AdminRouteGuard allowedRoles={['admin', 'accountant']}>
                  <FeatureRoute flag="invoicing">
                    <BankAccountsSettingsPage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/admin/settings/invoice-branding"
              element={
                <AdminRouteGuard allowedRoles={['admin', 'accountant']}>
                  <FeatureRoute flag="invoicing">
                    <InvoiceBrandingSettingsPage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />

            {/* Time Tracking → Non-Billable Categories (admin CRUD) */}
            <Route
              path="/admin/non-billable-categories"
              element={
                <AdminRouteGuard allowedRoles={['admin']}>
                  <FeatureRoute flag="time_tracking">
                    <NonBillableCategoriesSettingsPage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />

            {/* Engineer self-service profile (`/me`) — same content for
                all three roles, wrapped in the engineer shell (UserLayout).
                Admins and managers have their own variant at `/admin/me`
                below that uses AdminLayout instead, so they keep their
                full sidebar while viewing their profile. */}
            <Route
              path="/me"
              element={
                <AdminRouteGuard allowedRoles={['admin', 'manager', 'user']}>
                  <MyProfilePage />
                </AdminRouteGuard>
              }
            />
            <Route
              path="/admin/me"
              element={
                <AdminRouteGuard allowedRoles={['admin', 'manager']}>
                  <FeatureRoute flag="employees">
                    <AdminMyProfilePage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />

            {/* Phase 2 — Time Tracking
                /timesheets and /timesheets/:id/edit are accessible to every
                authenticated role. The grid scopes ownership server-side via
                TimesheetPolicy. /admin/timesheets is the manager/admin review queue. */}
            <Route
              path="/timesheets"
              element={
                <AdminRouteGuard allowedRoles={['admin', 'manager', 'user']}>
                  <FeatureRoute flag="time_tracking">
                    <MyTimesheetsPage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/timesheets/:id/edit"
              element={
                <AdminRouteGuard allowedRoles={['admin', 'manager', 'user']}>
                  <FeatureRoute flag="time_tracking">
                    <TimesheetGridPage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/admin/timesheets"
              element={
                <AdminRouteGuard allowedRoles={['admin', 'manager']}>
                  <FeatureRoute flag="time_tracking">
                    <PermissionRoute permission="timesheets.view">
                      <AdminTimesheetsListPage />
                    </PermissionRoute>
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />
            {/* Admin variant of the grid — same component, admin shell,
                read-only grid with Approve/Send-back actions. Navigated
                from the admin timesheets review queue. */}
            <Route
              path="/admin/timesheets/:id/edit"
              element={
                <AdminRouteGuard allowedRoles={['admin', 'manager']}>
                  <FeatureRoute flag="time_tracking">
                    <PermissionRoute permission="timesheets.view">
                      <AdminTimesheetGridPage />
                    </PermissionRoute>
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />

            {/* Phase 2 Task 02-06 — Monthly Summary report
                Gated by `reports` so the admin can hide just this report
                from Settings → Modules without disabling the rest of
                Time Tracking. */}
            <Route
              path="/admin/timesheets/summary"
              element={
                <AdminRouteGuard allowedRoles={['admin', 'manager']}>
                  <FeatureRoute flag="reports">
                    <PermissionRoute permission="monthly_summary.view">
                      <MonthlySummaryPage />
                    </PermissionRoute>
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />

            {/* Reporting module — currently hosts the new Time Tracking
                Report. Reuses the `reports` feature flag so a single
                toggle in Settings → Modules hides every reporting
                surface (Monthly Summary + Reporting group + this page)
                consistently. */}
            <Route
              path="/admin/reports/time-tracking"
              element={
                <AdminRouteGuard allowedRoles={['admin', 'manager']}>
                  <FeatureRoute flag="reports">
                    <PermissionRoute permission="time_tracking_reporting.view">
                      <TimeTrackingReportPage />
                    </PermissionRoute>
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/admin/reports/invoicing"
              element={
                // Accountants still pass this guard so old bookmarks
                // redirect to /accountant/reports/invoicing (see
                // InvoicingReportPage). Admins stay here with AdminLayout.
                <AdminRouteGuard allowedRoles={['admin', 'accountant']}>
                  <FeatureRoute flag="reports">
                    <PermissionRoute permission="invoicing_reporting.view">
                      <InvoicingReportPage />
                    </PermissionRoute>
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />

            {/* Phase 8 — Tasks
                /tasks is the engineer-shell variant (UserLayout, trimmed
                sidebar); /admin/tasks is the admin/manager variant
                (AdminLayout, full sidebar). Both render the same
                layout-agnostic TasksPage — mirroring the /me vs /admin/me
                split. Task scope is enforced server-side via TaskPolicy +
                Task::scopeForUser, so an engineer only ever sees their own
                projects' tasks regardless of which shell they're in. */}
            <Route
              path="/tasks"
              element={
                <AdminRouteGuard allowedRoles={['user']}>
                  <FeatureRoute flag="tasks">
                    <UserTasksPage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/admin/tasks"
              element={
                <AdminRouteGuard allowedRoles={['admin', 'manager', 'user']}>
                  <FeatureRoute flag="tasks">
                    <TasksPage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/admin/task-statuses"
              element={
                <AdminRouteGuard allowedRoles={['admin']}>
                  <FeatureRoute flag="tasks">
                    <TaskStatusesPage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/admin/project-statuses"
              element={
                <AdminRouteGuard allowedRoles={['admin']}>
                  <FeatureRoute flag="projects">
                    <ProjectStatusesPage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />

            {/* Phase 4 — Leave Management
                /leave/* is the shared self-service area (every role with
                an employee record; the pages pick UserLayout vs the
                management shell themselves — mirrors /timesheets).
                /admin/leave/* is the management area: requests + approvals
                + calendar for admin & manager (manager data is scoped
                server-side via ManagerScopeService), while types /
                balances / holidays configuration stays admin-only. */}
            <Route
              path="/leave"
              element={
                <AdminRouteGuard allowedRoles={['admin', 'manager', 'user']}>
                  <FeatureRoute flag="leave">
                    <MyLeavePage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/leave/new"
              element={
                <AdminRouteGuard allowedRoles={['admin', 'manager', 'user']}>
                  <FeatureRoute flag="leave">
                    <LeaveRequestFormPage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/leave/requests"
              element={
                <AdminRouteGuard allowedRoles={['admin', 'manager', 'user']}>
                  <FeatureRoute flag="leave">
                    <MyLeaveRequestsPage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/leave/requests/:id"
              element={
                <AdminRouteGuard allowedRoles={['admin', 'manager', 'user']}>
                  <FeatureRoute flag="leave">
                    <LeaveRequestDetailPage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/leave/calendar"
              element={
                <AdminRouteGuard allowedRoles={['admin', 'manager', 'user']}>
                  <FeatureRoute flag="leave">
                    <LeaveCalendarPage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/admin/leave"
              element={
                <AdminRouteGuard allowedRoles={['admin', 'manager']}>
                  <FeatureRoute flag="leave">
                    <AdminLeaveRequestsPage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/admin/leave/approvals"
              element={
                <AdminRouteGuard allowedRoles={['admin', 'manager']}>
                  <FeatureRoute flag="leave">
                    <LeaveApprovalsPage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/admin/leave/requests/:id"
              element={
                <AdminRouteGuard allowedRoles={['admin', 'manager']}>
                  <FeatureRoute flag="leave">
                    <LeaveRequestDetailPage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/admin/leave/calendar"
              element={
                <AdminRouteGuard allowedRoles={['admin', 'manager']}>
                  <FeatureRoute flag="leave">
                    <LeaveCalendarPage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/admin/leave/types"
              element={
                <AdminRouteGuard allowedRoles={['admin']}>
                  <FeatureRoute flag="leave">
                    <LeaveTypesAdminPage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/admin/leave/balances"
              element={
                <AdminRouteGuard allowedRoles={['admin']}>
                  <FeatureRoute flag="leave">
                    <LeaveBalancesAdminPage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/admin/leave/holidays"
              element={
                <AdminRouteGuard allowedRoles={['admin']}>
                  <FeatureRoute flag="leave">
                    <PublicHolidaysAdminPage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />

            {/* Phase 5 — Payroll */}
            <Route
              path="/admin/payroll"
              element={
                <AdminRouteGuard allowedRoles={['admin']}>
                  <FeatureRoute flag="payroll">
                    <PermissionRoute permission="payroll.view">
                      <PayrollPeriodsListPage />
                    </PermissionRoute>
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/admin/payroll/:periodId"
              element={
                <AdminRouteGuard allowedRoles={['admin']}>
                  <FeatureRoute flag="payroll">
                    <PermissionRoute permission="payroll.view">
                      <PayrollPeriodDetailPage />
                    </PermissionRoute>
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/admin/payroll/:periodId/slips/:slipId"
              element={
                <AdminRouteGuard allowedRoles={['admin']}>
                  <FeatureRoute flag="payroll">
                    <PermissionRoute permission="payroll.view">
                      <SalarySlipDetailPage />
                    </PermissionRoute>
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/admin/payroll/:periodId/breakdown"
              element={
                <AdminRouteGuard allowedRoles={['admin']}>
                  <FeatureRoute flag="payroll">
                    <PermissionRoute permission="payroll.view">
                      <PayrollBreakdownPage />
                    </PermissionRoute>
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />

            {/* Phase 3 — Accounting: Deletion Requests Queue (Admin) */}
            <Route
              path="/admin/deletion-requests"
              element={
                <AdminRouteGuard allowedRoles={['admin']}>
                  <FeatureRoute flag="accounting">
                    <DeletionRequestsListPage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/admin/deletion-requests/:id"
              element={
                <AdminRouteGuard allowedRoles={['admin']}>
                  <FeatureRoute flag="accounting">
                    <DeletionRequestDetailPage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />

            {/* ── Manager area (`/manager/*`) ──────────────────────────
                Managers get their own URL prefix + dedicated sidebar
                (ManagerLayout, reached via AdminLayout's role delegation).
                Every route below renders the SAME page component as its
                `/admin` (or `/me` / `/timesheets`) twin — only the URL and
                shell differ. `AdminRouteGuard` canonicalizes any stray
                `/admin/*` URL a manager lands on back into `/manager/*`.

                Landing: `/manager` shows the profile (same as `/me`);
                `/manager/dashboard` is the dashboard. Own timesheets live
                at `/manager/my-timesheets` so they don't collide with the
                team-review list at `/manager/timesheets`. */}
            <Route
              path="/manager"
              element={
                <AdminRouteGuard allowedRoles={['manager']}>
                  <FeatureRoute flag="employees">
                    <AdminMyProfilePage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/manager/me"
              element={
                <AdminRouteGuard allowedRoles={['manager']}>
                  <FeatureRoute flag="employees">
                    <AdminMyProfilePage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/manager/dashboard"
              element={<AdminRouteGuard allowedRoles={['manager']}><AdminDashboard /></AdminRouteGuard>}
            />
            <Route
              path="/manager/employees"
              element={
                <AdminRouteGuard allowedRoles={['manager']}>
                  <FeatureRoute flag="employees"><EmployeesListPage /></FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/manager/employees/:id"
              element={
                <AdminRouteGuard allowedRoles={['manager']}>
                  <FeatureRoute flag="employees"><EmployeeDetailPage /></FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/manager/projects"
              element={
                <AdminRouteGuard allowedRoles={['manager']}>
                  <FeatureRoute flag="projects"><ProjectsListPage /></FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/manager/projects/new"
              element={
                <AdminRouteGuard allowedRoles={['manager']}>
                  <FeatureRoute flag="projects"><ProjectFormPage /></FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/manager/projects/:id/edit"
              element={
                <AdminRouteGuard allowedRoles={['manager']}>
                  <FeatureRoute flag="projects"><ProjectFormPage /></FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/manager/projects/:id"
              element={
                <AdminRouteGuard allowedRoles={['manager']}>
                  <FeatureRoute flag="projects"><ProjectDetailPage /></FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/manager/clients"
              element={
                <AdminRouteGuard allowedRoles={['manager']}>
                  <FeatureRoute flag="projects"><ClientsListPage /></FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/manager/clients/:id"
              element={
                <AdminRouteGuard allowedRoles={['manager']}>
                  <FeatureRoute flag="projects"><ClientDetailPage /></FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/manager/timesheets"
              element={
                <AdminRouteGuard allowedRoles={['manager']}>
                  <FeatureRoute flag="time_tracking">
                    <PermissionRoute permission="timesheets.view">
                      <AdminTimesheetsListPage />
                    </PermissionRoute>
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/manager/timesheets/:id/edit"
              element={
                <AdminRouteGuard allowedRoles={['manager']}>
                  <FeatureRoute flag="time_tracking">
                    <PermissionRoute permission="timesheets.view">
                      <AdminTimesheetGridPage />
                    </PermissionRoute>
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/manager/timesheets/summary"
              element={
                <AdminRouteGuard allowedRoles={['manager']}>
                  <FeatureRoute flag="reports">
                    <PermissionRoute permission="monthly_summary.view">
                      <MonthlySummaryPage />
                    </PermissionRoute>
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/manager/my-timesheets"
              element={
                <AdminRouteGuard allowedRoles={['manager']}>
                  <FeatureRoute flag="time_tracking"><MyTimesheetsPage /></FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/manager/my-timesheets/:id/edit"
              element={
                <AdminRouteGuard allowedRoles={['manager']}>
                  <FeatureRoute flag="time_tracking"><TimesheetGridPage /></FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/manager/reports/time-tracking"
              element={
                <AdminRouteGuard allowedRoles={['manager']}>
                  <FeatureRoute flag="reports">
                    <PermissionRoute permission="time_tracking_reporting.view">
                      <TimeTrackingReportPage />
                    </PermissionRoute>
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />
            {/* /manager/reports/invoicing intentionally removed (FEAT-007) —
                managers must not see invoicing data. The backend invoicing
                report endpoint is admin-only (see ReportingController routes). */}
            <Route
              path="/manager/tasks"
              element={
                <AdminRouteGuard allowedRoles={['manager']}>
                  <FeatureRoute flag="tasks"><TasksPage /></FeatureRoute>
                </AdminRouteGuard>
              }
            />
            {/* Phase 4 — Leave: manager twins of the /admin/leave pages.
                Data is scoped to the manager's team server-side. */}
            <Route
              path="/manager/leave"
              element={
                <AdminRouteGuard allowedRoles={['manager']}>
                  <FeatureRoute flag="leave"><AdminLeaveRequestsPage /></FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/manager/leave/approvals"
              element={
                <AdminRouteGuard allowedRoles={['manager']}>
                  <FeatureRoute flag="leave"><LeaveApprovalsPage /></FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/manager/leave/requests/:id"
              element={
                <AdminRouteGuard allowedRoles={['manager']}>
                  <FeatureRoute flag="leave"><LeaveRequestDetailPage /></FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/manager/leave/calendar"
              element={
                <AdminRouteGuard allowedRoles={['manager']}>
                  <FeatureRoute flag="leave"><LeaveCalendarPage /></FeatureRoute>
                </AdminRouteGuard>
              }
            />

            {/* Accountant Routes — finance role with its own shell.
                Login is unified into /auth — redirect any bookmarked links. */}
            <Route path="/accountant/login" element={<Navigate to="/auth" replace />} />
            <Route
              path="/accountant"
              element={
                <AccountantRouteGuard>
                  <AccountantDashboard />
                </AccountantRouteGuard>
              }
            />
            {/* Self-service profile in the accountant shell. Accountants
                have no employee record, so /me (AdminRouteGuard) would
                bounce them — this is their own twin of the profile page. */}
            <Route
              path="/accountant/me"
              element={
                <AccountantRouteGuard>
                  <AccountantMyProfilePage />
                </AccountantRouteGuard>
              }
            />
            <Route
              path="/accountant/projects"
              element={
                <AccountantRouteGuard>
                  <AccountantProjectsList />
                </AccountantRouteGuard>
              }
            />
            <Route
              path="/accountant/projects/:id"
              element={
                <AccountantRouteGuard>
                  <AccountantProjectDetail />
                </AccountantRouteGuard>
              }
            />

            <Route
              path="/accountant/employees"
              element={
                <AccountantRouteGuard>
                  <FeatureRoute flag="employees">
                    <PermissionRoute permission="employees.view">
                      <EmployeesListPage />
                    </PermissionRoute>
                  </FeatureRoute>
                </AccountantRouteGuard>
              }
            />
            <Route
              path="/accountant/employees/:id"
              element={
                <AccountantRouteGuard>
                  <FeatureRoute flag="employees">
                    <PermissionRoute permission="employees.view">
                      <EmployeeDetailPage />
                    </PermissionRoute>
                  </FeatureRoute>
                </AccountantRouteGuard>
              }
            />

            {/* Accountant payroll — project-scoped. Generate is grant-gated. */}
            <Route
              path="/accountant/payroll"
              element={
                <AccountantRouteGuard>
                  <FeatureRoute flag="payroll">
                    <PermissionRoute permission="payroll.view">
                      <PayrollPeriodsListPage />
                    </PermissionRoute>
                  </FeatureRoute>
                </AccountantRouteGuard>
              }
            />
            <Route
              path="/accountant/payroll/:periodId"
              element={
                <AccountantRouteGuard>
                  <FeatureRoute flag="payroll">
                    <PermissionRoute permission="payroll.view">
                      <PayrollPeriodDetailPage />
                    </PermissionRoute>
                  </FeatureRoute>
                </AccountantRouteGuard>
              }
            />
            <Route
              path="/accountant/payroll/:periodId/slips/:slipId"
              element={
                <AccountantRouteGuard>
                  <FeatureRoute flag="payroll">
                    <PermissionRoute permission="payroll.view">
                      <SalarySlipDetailPage />
                    </PermissionRoute>
                  </FeatureRoute>
                </AccountantRouteGuard>
              }
            />
            <Route
              path="/accountant/payroll/:periodId/breakdown"
              element={
                <AccountantRouteGuard>
                  <FeatureRoute flag="payroll">
                    <PermissionRoute permission="payroll.view">
                      <PayrollBreakdownPage />
                    </PermissionRoute>
                  </FeatureRoute>
                </AccountantRouteGuard>
              }
            />

            <Route
              path="/accountant/settings/work-rules"
              element={
                <AccountantRouteGuard>
                  <FeatureRoute flag="time_tracking">
                    <AccountantWorkRulesPage />
                  </FeatureRoute>
                </AccountantRouteGuard>
              }
            />
            <Route
              path="/accountant/reports/invoicing"
              element={
                <AccountantRouteGuard>
                  <FeatureRoute flag="reports">
                    <PermissionRoute permission="invoicing_reporting.view">
                      <AccountantInvoicingReportPage />
                    </PermissionRoute>
                  </FeatureRoute>
                </AccountantRouteGuard>
              }
            />

            {/* Soft 404 for routes whose feature flag is off */}
            <Route path="/disabled-module" element={<DisabledModulePage />} />

            {/* In-app documentation — reachable by every authenticated
                role (admin, manager, accountant, engineer). Not behind a
                feature flag; a page whose front-matter carries a
                feature_flag hides itself when that module is OFF. */}
            <Route
              path="/docs"
              element={
                <DocsRouteGuard>
                  <DocsHome />
                </DocsRouteGuard>
              }
            />
            <Route
              path="/docs/:group/:slug"
              element={
                <DocsRouteGuard>
                  <DocsPageView />
                </DocsRouteGuard>
              }
            />

            {/* Catch-all route */}
            <Route path="*" element={<NotFound />} />
          </Routes>
          </BreadcrumbProvider>
          </AuthProvider>
        </BrowserRouter>
      </TooltipProvider>
    </ThemeProvider>
  </QueryClientProvider>
);

export default App;
