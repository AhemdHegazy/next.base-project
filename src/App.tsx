import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { AuthRouteGuard } from "@/components/AuthRouteGuard";
import { ImpersonationBanner } from "@/components/common/ImpersonationBanner";
import { SEO } from "@/components/SEO";

import Auth from "./pages/Auth";
import LandingPage from "./pages/Landing";
import ResetPassword from "./pages/ResetPassword";
import VerifyPhone from "./pages/VerifyPhone";
import NotFound from "./pages/NotFound";
import DisabledModulePage from "./pages/DisabledModule";
import MyProfilePage, { AdminMyProfilePage } from "./pages/MyProfile";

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
import WorkRulesSettingsPage from "./pages/admin/settings/WorkRules";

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

import { AdminRouteGuard } from "@/components/admin/AdminRouteGuard";
import { FeatureRoute } from "@/components/common/FeatureRoute";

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
                    <EmployeesListPage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/admin/employees/new"
              element={
                <AdminRouteGuard allowedRoles={['admin', 'manager']}>
                  <FeatureRoute flag="employees">
                    <EmployeeFormPage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/admin/employees/:id"
              element={
                <AdminRouteGuard allowedRoles={['admin', 'manager']}>
                  <FeatureRoute flag="employees">
                    <EmployeeDetailPage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />
            <Route
              path="/admin/employees/:id/edit"
              element={
                <AdminRouteGuard allowedRoles={['admin', 'manager']}>
                  <FeatureRoute flag="employees">
                    <EmployeeFormPage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />

            {/* Phase 1 (extension) — Projects
                Minimum CRUD on the 8-column projects table. Gated by
                the `projects` feature flag so it can be hidden without
                a deploy. Only admins can reach the form routes — the
                list/detail routes are open to managers too so they can
                look up project codes while reviewing timesheets. */}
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

            {/* Admin → Settings → Work Rules (hours/day, days/month, OT multiplier) */}
            <Route
              path="/admin/settings/work-rules"
              element={<AdminRouteGuard><WorkRulesSettingsPage /></AdminRouteGuard>}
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
                    <AdminTimesheetsListPage />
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
                    <AdminTimesheetGridPage />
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
                    <MonthlySummaryPage />
                  </FeatureRoute>
                </AdminRouteGuard>
              }
            />

            {/* Soft 404 for routes whose feature flag is off */}
            <Route path="/disabled-module" element={<DisabledModulePage />} />

            {/* Catch-all route */}
            <Route path="*" element={<NotFound />} />
          </Routes>
          </AuthProvider>
        </BrowserRouter>
      </TooltipProvider>
    </ThemeProvider>
  </QueryClientProvider>
);

export default App;
