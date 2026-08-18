import { lazy, Suspense } from 'react';
import { ThemeProvider } from 'next-themes';
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { SoundProvider } from "@/contexts/SoundContext";
import { UiConfigProvider } from "@/contexts/UiConfigContext";
import { OnboardingProvider } from "@/components/onboarding/OnboardingProvider";
import { AuthRouteGuard } from "@/components/AuthRouteGuard";
import { SEO } from "@/components/SEO";

import LandingPage from "./pages/public/LandingPage";
import GuestPage from "./pages/public/GuestPage";
import DocsPage from "./pages/DocsPage";
import PassportPublicPage from "./pages/public/PassportPublicPage";
import JoinPage from "./pages/public/JoinPage";
import Auth from "./pages/Auth";
import ResetPassword from "./pages/ResetPassword";
import ForgotPassword from "./pages/ForgotPassword";
import StaffRegister from "./pages/StaffRegister";
import VerifyPhone from "./pages/VerifyPhone";
import NotFound from "./pages/NotFound";

// Admin pages
import AdminLogin from "./pages/admin/Login";
import AdminDashboard from "./pages/admin/Dashboard";
import AdminUsers from "./pages/admin/Users";
import AdminNewUser from "./pages/admin/NewUser";
import AdminUsersPage from "./pages/admin/AdminUsers";
import NewAdminUser from "./pages/admin/NewAdminUser";
import AdminAreasPage from "./pages/admin/AreasPage";
import AdminDistrictsPage from "./pages/admin/DistrictsPage";
import AdminDepartmentsPage from "./pages/admin/DepartmentsPage";
import AdminSchoolsPage from "./pages/admin/SchoolsPage";
import AdminPeoplePage from "./pages/admin/UsersPage";
import AdminAssignmentsPage from "./pages/admin/AssignmentsPage";
import AdminActivitiesPage from "./pages/admin/ActivitiesPage";
import AdminReportsPage from "./pages/admin/ReportsPage";
import AdminLogsPage from "./pages/admin/LogsPage";
import AdminRolesPage from "./pages/admin/RolesPermissionsPage";
import AdminProfilePage from "./pages/admin/ProfilePage";
import AdminAssessmentsPage from "./pages/admin/AssessmentsPage";
import AdminAssessmentCategoriesPage from "./pages/admin/AssessmentCategoriesPage";
import AdminCategoriesPage from "./pages/admin/CategoriesPage";
import AdminCategoryQuestionsPage from "./pages/admin/CategoryQuestionsPage";
import AdminSkillsPage from "./pages/admin/SkillsPage";
import AdminReportLinksPage from "./pages/admin/ReportLinksPage";
import AdminSiteSettingsPage from "./pages/admin/SiteSettingsPage";
import AdminGuestPageEditorPage from "./pages/admin/GuestPageEditorPage";
import AdminDocsPage from "./pages/admin/DocsAdminPage";
import AdminDocEditorPage from "./pages/admin/DocEditorPage";
import AdminCareerPathsPage from "./pages/admin/CareerPathsPage";
import AdminCareerPathDetailPage from "./pages/admin/CareerPathDetailPage";
import AdminSkillPlansPage from "./pages/admin/SkillPlansPage";
import AdminLevelsPage from "./pages/admin/LevelsPage";
import AdminRecommendationsPage from "./pages/admin/RecommendationsPage";
import AdminAssignsPage from "./pages/admin/AssignsPage";
import AdminJourneysPage from "./pages/admin/JourneysPage";
import AdminJourneyEditorPage from "./pages/admin/JourneyEditorPage";
import AdminJourneyMapPage from "./pages/admin/JourneyMapPage";
import AdminPassportDesignPage from "./pages/admin/PassportDesignPage";
import AdminStepListPage from "./pages/admin/StepListPage";
import AdminWorkshopsPage from "./pages/admin/WorkshopsPage";
import AdminJourneyOverviewPage from "./pages/admin/JourneyOverviewPage";
import { AdminRouteGuard } from "@/components/admin/AdminRouteGuard";

// Manager pages
import ManagerLogin from "./pages/manager/Login";
import ManagerDashboard from "./pages/manager/Dashboard";
import ManagerDepartmentsPage from "./pages/manager/DepartmentsPage";
import ManagerSchoolsPage from "./pages/manager/SchoolsPage";
import ManagerTeachersPage from "./pages/manager/TeachersPage";
import ManagerStudentsPage from "./pages/manager/StudentsPage";
import ManagerReportsPage from "./pages/manager/ReportsPage";
import ManagerReportLinksPage from "./pages/manager/ReportLinksPage";
import ManagerNotificationsPage from "./pages/manager/NotificationsPage";
import AdminNotificationsPage from "./pages/admin/NotificationsPage";
import ManagerProfilePage from "./pages/manager/ProfilePage";
import ManagerJourneyPage from "./pages/manager/JourneyPage";
import ManagerJourneyPreview from "./pages/manager/JourneyPreview";
import { ManagerRouteGuard } from "@/components/manager/ManagerRouteGuard";

// Teacher pages
import TeacherLogin from "./pages/teacher/Login";
import TeacherDashboard from "./pages/teacher/Dashboard";
import TeacherStudentsPage from "./pages/teacher/StudentsPage";
import TeacherReportsPage from "./pages/teacher/ReportsPage";
import TeacherProfilePage from "./pages/teacher/ProfilePage";
import TeacherNotificationsPage from "./pages/teacher/NotificationsPage";
import TeacherMessagesPage from "./pages/teacher/MessagesPage";
import TeacherWorkshopsPage from "./pages/teacher/WorkshopsPage";
import TeacherStudentDetailPage from "./pages/teacher/StudentDetailPage";
import TeacherJourneyDashboard from "./pages/teacher/journey/TeacherJourneyDashboard";
import TeacherApprovalQueue from "./pages/teacher/journey/ApprovalQueue";
import TeacherStepApprovalView from "./pages/teacher/journey/StepApprovalView";
import TeacherAttendanceRoster from "./pages/teacher/journey/AttendanceRoster";
import TeacherCommunityOverview from "./pages/teacher/journey/CommunityOverview";
import TeacherStudentJourneyDetail from "./pages/teacher/journey/StudentJourneyDetail";
import TeacherJourneyPreview from "./pages/teacher/journey/JourneyPreview";
import { TeacherRouteGuard } from "@/components/teacher/TeacherRouteGuard";

// Student pages
import StudentLogin from "./pages/login";
import StudentDashboard from "./pages/student/Dashboard";
import StudentAchievementsPage from "./pages/student/AchievementsPage";
import StudentPassportPage from "./pages/student/PassportPage";
import StudentJourneyPage from "./pages/student/JourneyPage";
import StudentStepViewPage from "./pages/student/StepViewPage";
import StudentGradesPage from "./pages/student/GradesPage";
import StudentTeacherPage from "./pages/student/TeacherPage";
import StudentNotificationsPage from "./pages/student/NotificationsPage";
import StudentMessagesPage from "./pages/student/MessagesPage";
import StudentProfilePage from "./pages/student/ProfilePage";
import AssessmentsPage from "./pages/student/AssessmentsPage";
import AssessmentTakePage from "./pages/student/AssessmentTakePage";
import AssessmentResultsPage from "./pages/student/AssessmentResultsPage";
import AssessmentHistoryPage from "./pages/student/AssessmentHistoryPage";
import StudentWorkshopsPage from "./pages/student/WorkshopsPage";
import { StudentRouteGuard } from "@/components/student/StudentRouteGuard";

// Dev-only tools — lazy so they stay out of the production bundle.
const HotspotEditorPage = lazy(() => import("./pages/dev/HotspotEditorPage"));

// Configure React Query with proper caching to prevent duplicate requests
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Short stale window so facilitator approvals (attendance, reviews) reach
      // the student without a full reload. Previously 5 min + refetchOnMount:false
      // left journey status stuck after the teacher marked اللقاء التعريفي.
      staleTime: 30 * 1000,
      gcTime: 10 * 60 * 1000,
      refetchOnWindowFocus: true,
      refetchOnMount: true,
      refetchOnReconnect: true,
      retry: 1,
    },
  },
});

const App = () => (
  <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <BrowserRouter>
        <AuthProvider>
          {/* Inside AuthProvider: the mute is an account preference, so it needs a user. */}
          <SoundProvider>
          <UiConfigProvider>
          <OnboardingProvider>
          <SEO />
          <Toaster />
          <Sonner />
          <Routes>
            {/* Landing page */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/guest" element={<GuestPage />} />
            {/* Docs centre — intentionally unguarded: guests read the public
                documents, signed-in readers get their own role's inside their
                own layout, and one shared link works for everybody. */}
            <Route path="/docs" element={<DocsPage />} />
            {/* Public passport */}
            <Route path="/passport/:uuid" element={<PassportPublicPage />} />
            {/* Student self-enrollment — public, reachable only with a teacher's invite code */}
            <Route path="/join/:code" element={<JoinPage />} />
            {/* Auth routes */}
            <Route path="/login" element={<StudentLogin />} />
            <Route path="/auth" element={<AuthRouteGuard><Auth /></AuthRouteGuard>} />
            <Route path="/verify-phone" element={<VerifyPhone />} />

            {/* Staff self-registration — accounts start inactive, pending admin approval */}
            <Route path="/teacher/register" element={<StaffRegister />} />
            <Route path="/manager/register" element={<StaffRegister />} />

            {/* Forgot password — per role */}
            <Route path="/student/forgot-password" element={<ForgotPassword />} />
            <Route path="/teacher/forgot-password" element={<ForgotPassword />} />
            <Route path="/manager/forgot-password" element={<ForgotPassword />} />
            <Route path="/admin/forgot-password" element={<ForgotPassword />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />

            {/* Reset password — per role */}
            <Route path="/student/reset-password" element={<ResetPassword />} />
            <Route path="/teacher/reset-password" element={<ResetPassword />} />
            <Route path="/manager/reset-password" element={<ResetPassword />} />
            <Route path="/admin/reset-password" element={<ResetPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />

            {/* Admin Routes */}
            <Route path="/admin/login" element={<AdminLogin />} />
            <Route path="/admin" element={<AdminRouteGuard><AdminDashboard /></AdminRouteGuard>} />
            <Route path="/admin/users" element={<AdminRouteGuard><AdminUsers /></AdminRouteGuard>} />
            <Route path="/admin/users/new" element={<AdminRouteGuard><AdminNewUser /></AdminRouteGuard>} />
            <Route path="/admin/admin-users" element={<AdminRouteGuard><AdminUsersPage /></AdminRouteGuard>} />
            <Route path="/admin/admin-users/new" element={<AdminRouteGuard><NewAdminUser /></AdminRouteGuard>} />
            <Route path="/admin/areas" element={<AdminRouteGuard><AdminAreasPage /></AdminRouteGuard>} />
            <Route path="/admin/districts" element={<AdminRouteGuard><AdminDistrictsPage /></AdminRouteGuard>} />
            <Route path="/admin/departments" element={<AdminRouteGuard><AdminDepartmentsPage /></AdminRouteGuard>} />
            <Route path="/admin/schools" element={<AdminRouteGuard><AdminSchoolsPage /></AdminRouteGuard>} />
            <Route path="/admin/managers" element={<AdminRouteGuard><AdminPeoplePage role="manager" /></AdminRouteGuard>} />
            <Route path="/admin/teachers" element={<AdminRouteGuard><AdminPeoplePage role="teacher" /></AdminRouteGuard>} />
            <Route path="/admin/students" element={<AdminRouteGuard><AdminPeoplePage role="student" /></AdminRouteGuard>} />
            <Route path="/admin/assignments" element={<AdminRouteGuard><AdminAssignmentsPage /></AdminRouteGuard>} />
            <Route path="/admin/activities" element={<AdminRouteGuard><AdminActivitiesPage /></AdminRouteGuard>} />
            <Route path="/admin/reports" element={<AdminRouteGuard><AdminReportsPage /></AdminRouteGuard>} />
            <Route path="/admin/report-links" element={<AdminRouteGuard><AdminReportLinksPage /></AdminRouteGuard>} />
            <Route path="/admin/site-settings" element={<AdminRouteGuard><AdminSiteSettingsPage /></AdminRouteGuard>} />
            <Route path="/admin/guest-page" element={<AdminRouteGuard><AdminGuestPageEditorPage /></AdminRouteGuard>} />
            <Route path="/admin/docs" element={<AdminRouteGuard><AdminDocsPage /></AdminRouteGuard>} />
            <Route path="/admin/docs/:id" element={<AdminRouteGuard><AdminDocEditorPage /></AdminRouteGuard>} />
            {/* FAQs moved into إعدادات الموقع as a tab — keep the old path working. */}
            <Route path="/admin/faqs" element={<Navigate to="/admin/site-settings?tab=faqs" replace />} />
            <Route path="/admin/logs" element={<AdminRouteGuard><AdminLogsPage /></AdminRouteGuard>} />
            <Route path="/admin/roles" element={<AdminRouteGuard><AdminRolesPage /></AdminRouteGuard>} />
            <Route path="/admin/profile" element={<AdminRouteGuard><AdminProfilePage /></AdminRouteGuard>} />
            <Route path="/admin/assessments" element={<AdminRouteGuard><AdminAssessmentsPage /></AdminRouteGuard>} />
            <Route path="/admin/assessments/:assessmentId/categories" element={<AdminRouteGuard><AdminAssessmentCategoriesPage /></AdminRouteGuard>} />
            {/* The assessment is load-bearing: a domain is shared, so questions must be scoped by both. */}
            <Route path="/admin/assessments/:assessmentId/categories/:categoryId/questions" element={<AdminRouteGuard><AdminCategoryQuestionsPage /></AdminRouteGuard>} />
            <Route path="/admin/categories" element={<AdminRouteGuard><AdminCategoriesPage /></AdminRouteGuard>} />
            <Route path="/admin/skills" element={<AdminRouteGuard><AdminSkillsPage /></AdminRouteGuard>} />
            <Route path="/admin/career-paths" element={<AdminRouteGuard><AdminCareerPathsPage /></AdminRouteGuard>} />
            <Route path="/admin/career-paths/:categoryId" element={<AdminRouteGuard><AdminCareerPathDetailPage /></AdminRouteGuard>} />
            <Route path="/admin/skill-plans" element={<AdminRouteGuard><AdminSkillPlansPage /></AdminRouteGuard>} />
            <Route path="/admin/workshops" element={<AdminRouteGuard><AdminWorkshopsPage /></AdminRouteGuard>} />
            <Route path="/admin/levels" element={<AdminRouteGuard><AdminLevelsPage /></AdminRouteGuard>} />
            <Route path="/admin/recommendations" element={<AdminRouteGuard><AdminRecommendationsPage /></AdminRouteGuard>} />
            <Route path="/admin/assigns" element={<AdminRouteGuard><AdminAssignsPage /></AdminRouteGuard>} />
            <Route path="/admin/journeys" element={<AdminRouteGuard><AdminJourneysPage /></AdminRouteGuard>} />
            <Route path="/admin/journeys/:journeyId" element={<AdminRouteGuard><AdminJourneyEditorPage /></AdminRouteGuard>} />
            <Route path="/admin/journeys/:journeyId/map" element={<AdminRouteGuard><AdminJourneyMapPage /></AdminRouteGuard>} />
            <Route path="/admin/journeys/:journeyId/passport-design" element={<AdminRouteGuard><AdminPassportDesignPage /></AdminRouteGuard>} />
            <Route path="/admin/journeys/:journeyId/stations/:stationId/steps" element={<AdminRouteGuard><AdminStepListPage /></AdminRouteGuard>} />
            <Route path="/admin/journeys/:journeyId/phases/:phaseId/activities" element={<AdminRouteGuard><AdminStepListPage /></AdminRouteGuard>} />
            <Route path="/admin/journey-overview" element={<AdminRouteGuard><AdminJourneyOverviewPage /></AdminRouteGuard>} />
            <Route path="/admin/notifications" element={<AdminRouteGuard><AdminNotificationsPage /></AdminRouteGuard>} />

            {/* Manager Routes */}
            <Route path="/manager/login" element={<ManagerLogin />} />
            <Route path="/manager" element={<ManagerRouteGuard><ManagerDashboard /></ManagerRouteGuard>} />
            <Route path="/manager/departments" element={<ManagerRouteGuard><ManagerDepartmentsPage /></ManagerRouteGuard>} />
            <Route path="/manager/schools" element={<ManagerRouteGuard><ManagerSchoolsPage /></ManagerRouteGuard>} />
            <Route path="/manager/teachers" element={<ManagerRouteGuard><ManagerTeachersPage /></ManagerRouteGuard>} />
            <Route path="/manager/students" element={<ManagerRouteGuard><ManagerStudentsPage /></ManagerRouteGuard>} />
            <Route path="/manager/journey" element={<ManagerRouteGuard><ManagerJourneyPage /></ManagerRouteGuard>} />
            <Route path="/manager/roadmap" element={<ManagerRouteGuard><ManagerJourneyPreview /></ManagerRouteGuard>} />
            <Route path="/manager/reports" element={<ManagerRouteGuard><ManagerReportsPage /></ManagerRouteGuard>} />
            <Route path="/manager/report-links" element={<ManagerRouteGuard><ManagerReportLinksPage /></ManagerRouteGuard>} />
            <Route path="/manager/notifications" element={<ManagerRouteGuard><ManagerNotificationsPage /></ManagerRouteGuard>} />
            <Route path="/manager/profile" element={<ManagerRouteGuard><ManagerProfilePage /></ManagerRouteGuard>} />

            {/* Teacher Routes */}
            <Route path="/teacher/login" element={<TeacherLogin />} />
            <Route path="/teacher" element={<TeacherRouteGuard><TeacherDashboard /></TeacherRouteGuard>} />
            <Route path="/teacher/students" element={<TeacherRouteGuard><TeacherStudentsPage /></TeacherRouteGuard>} />
            <Route path="/teacher/students/:id" element={<TeacherRouteGuard><TeacherStudentDetailPage /></TeacherRouteGuard>} />
            <Route path="/teacher/journey" element={<TeacherRouteGuard><TeacherJourneyDashboard /></TeacherRouteGuard>} />
            <Route path="/teacher/roadmap" element={<TeacherRouteGuard><TeacherJourneyPreview /></TeacherRouteGuard>} />
            <Route path="/teacher/journey/queue" element={<TeacherRouteGuard><TeacherApprovalQueue /></TeacherRouteGuard>} />
            <Route path="/teacher/journey/submissions/:submissionId" element={<TeacherRouteGuard><TeacherStepApprovalView /></TeacherRouteGuard>} />
            <Route path="/teacher/journey/steps/:stepId/attendance" element={<TeacherRouteGuard><TeacherAttendanceRoster /></TeacherRouteGuard>} />
            <Route path="/teacher/journey/steps/:stepId/community" element={<TeacherRouteGuard><TeacherCommunityOverview /></TeacherRouteGuard>} />
            <Route path="/teacher/journey/students/:studentId" element={<TeacherRouteGuard><TeacherStudentJourneyDetail /></TeacherRouteGuard>} />
            <Route path="/teacher/reports" element={<TeacherRouteGuard><TeacherReportsPage /></TeacherRouteGuard>} />
            <Route path="/teacher/profile" element={<TeacherRouteGuard><TeacherProfilePage /></TeacherRouteGuard>} />
            <Route path="/teacher/notifications" element={<TeacherRouteGuard><TeacherNotificationsPage /></TeacherRouteGuard>} />
            <Route path="/teacher/messages" element={<TeacherRouteGuard><TeacherMessagesPage /></TeacherRouteGuard>} />
            <Route path="/teacher/workshops" element={<TeacherRouteGuard><TeacherWorkshopsPage /></TeacherRouteGuard>} />

            {/* Student Routes (no /student prefix) */}
            <Route path="/dashboard"     element={<StudentRouteGuard><StudentDashboard /></StudentRouteGuard>} />
            <Route path="/achievements"  element={<StudentRouteGuard><StudentAchievementsPage /></StudentRouteGuard>} />
            <Route path="/passport"      element={<StudentRouteGuard><StudentPassportPage /></StudentRouteGuard>} />
            <Route path="/journey"       element={<StudentRouteGuard><StudentJourneyPage /></StudentRouteGuard>} />
            <Route path="/journey/stations/:stationId/steps/:stepId" element={<StudentRouteGuard><StudentStepViewPage /></StudentRouteGuard>} />
            <Route path="/journey/steps/:stepId" element={<StudentRouteGuard><StudentStepViewPage /></StudentRouteGuard>} />
            <Route path="/grades"        element={<StudentRouteGuard><StudentGradesPage /></StudentRouteGuard>} />
            <Route path="/my-teacher"    element={<StudentRouteGuard><StudentTeacherPage /></StudentRouteGuard>} />
            <Route path="/notifications" element={<StudentRouteGuard><StudentNotificationsPage /></StudentRouteGuard>} />
            <Route path="/messages"      element={<StudentRouteGuard><StudentMessagesPage /></StudentRouteGuard>} />
            <Route path="/profile"       element={<StudentRouteGuard><StudentProfilePage /></StudentRouteGuard>} />
            <Route path="/assessments"   element={<StudentRouteGuard><AssessmentsPage /></StudentRouteGuard>} />
            <Route path="/workshops"    element={<StudentRouteGuard><StudentWorkshopsPage /></StudentRouteGuard>} />
            <Route path="/assessment/:attemptId/take"    element={<StudentRouteGuard><AssessmentTakePage /></StudentRouteGuard>} />
            <Route path="/assessment/:attemptId/results" element={<StudentRouteGuard><AssessmentResultsPage /></StudentRouteGuard>} />
            <Route path="/my-assessments" element={<StudentRouteGuard><AssessmentHistoryPage /></StudentRouteGuard>} />

            {/* Dev-only tooling (excluded from production) */}
            {import.meta.env.DEV && (
              <Route
                path="/dev/hotspot-editor"
                element={
                  <Suspense fallback={<div className="p-10 text-center">جارٍ التحميل…</div>}>
                    <HotspotEditorPage />
                  </Suspense>
                }
              />
            )}

            {/* Catch-all route */}
            <Route path="*" element={<NotFound />} />
          </Routes>
          </OnboardingProvider>
          </UiConfigProvider>
          </SoundProvider>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
  </ThemeProvider>
);

export default App;
