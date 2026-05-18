import { lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'sonner'
import RoleGuard from '@/components/shared/RoleGuard'
import AppShell from '@/components/layout/AppShell'

const LandingPage           = lazy(() => import('@/pages/public/LandingPage'))
const LoginPage             = lazy(() => import('@/pages/auth/LoginPage'))
const ForgotPasswordPage    = lazy(() => import('@/pages/auth/ForgotPasswordPage'))
const ResetPasswordPage     = lazy(() => import('@/pages/auth/ResetPasswordPage'))

// Admin
const AdminDashboard  = lazy(() => import('@/pages/admin/AdminDashboard'))
const AreasPage       = lazy(() => import('@/pages/admin/AreasPage'))
const DepartmentsPage = lazy(() => import('@/pages/admin/DepartmentsPage'))
const SchoolsPage     = lazy(() => import('@/pages/admin/SchoolsPage'))
const ManagersPage    = lazy(() => import('@/pages/admin/UsersPage').then((m) => ({ default: () => m.default({ role: 'manager' }) })))
const TeachersAdminPage = lazy(() => import('@/pages/admin/UsersPage').then((m) => ({ default: () => m.default({ role: 'teacher' }) })))
const StudentsAdminPage = lazy(() => import('@/pages/admin/UsersPage').then((m) => ({ default: () => m.default({ role: 'student' }) })))
const AssignmentsPage = lazy(() => import('@/pages/admin/AssignmentsPage'))
const ActivitiesPage  = lazy(() => import('@/pages/admin/ActivitiesPage'))
const AdminReportsPage = lazy(() => import('@/pages/admin/ReportsPage'))

// Manager
const ManagerDashboard      = lazy(() => import('@/pages/manager/ManagerDashboard'))
const ManagerDepartmentsPage = lazy(() => import('@/pages/manager/DepartmentsPage'))
const ManagerSchoolsPage     = lazy(() => import('@/pages/manager/SchoolsPage'))
const ManagerTeachersPage    = lazy(() => import('@/pages/manager/TeachersPage'))
const ManagerStudentsPage    = lazy(() => import('@/pages/manager/StudentsPage'))
const ManagerReportsPage     = lazy(() => import('@/pages/manager/ReportsPage'))

// Teacher
const TeacherDashboard  = lazy(() => import('@/pages/teacher/TeacherDashboard'))
const TeacherStudentsPage = lazy(() => import('@/pages/teacher/StudentsPage'))
const TeacherJourneyPage  = lazy(() => import('@/pages/teacher/JourneyPage'))
const TeacherReportsPage  = lazy(() => import('@/pages/teacher/ReportsPage'))

// Student
const StudentDashboard  = lazy(() => import('@/pages/student/StudentDashboard'))
const StudentJourneyPage = lazy(() => import('@/pages/student/JourneyPage'))
const StudentGradesPage  = lazy(() => import('@/pages/student/GradesPage'))
const StudentTeacherPage = lazy(() => import('@/pages/student/TeacherPage'))

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 30_000 } },
})

function PageLoader() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <span className="text-muted-foreground text-sm">جارٍ التحميل...</span>
    </div>
  )
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            {/* Public */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />

            {/* Admin */}
            <Route element={<RoleGuard roles={['admin']} />}>
              <Route element={<AppShell />}>
                <Route path="/admin" element={<AdminDashboard />} />
                <Route path="/admin/areas" element={<AreasPage />} />
                <Route path="/admin/departments" element={<DepartmentsPage />} />
                <Route path="/admin/schools" element={<SchoolsPage />} />
                <Route path="/admin/managers" element={<ManagersPage />} />
                <Route path="/admin/teachers" element={<TeachersAdminPage />} />
                <Route path="/admin/students" element={<StudentsAdminPage />} />
                <Route path="/admin/assignments" element={<AssignmentsPage />} />
                <Route path="/admin/activities" element={<ActivitiesPage />} />
                <Route path="/admin/reports" element={<AdminReportsPage />} />
              </Route>
            </Route>

            {/* Manager */}
            <Route element={<RoleGuard roles={['manager']} />}>
              <Route element={<AppShell />}>
                <Route path="/manager" element={<ManagerDashboard />} />
                <Route path="/manager/departments" element={<ManagerDepartmentsPage />} />
                <Route path="/manager/schools" element={<ManagerSchoolsPage />} />
                <Route path="/manager/teachers" element={<ManagerTeachersPage />} />
                <Route path="/manager/students" element={<ManagerStudentsPage />} />
                <Route path="/manager/reports" element={<ManagerReportsPage />} />
              </Route>
            </Route>

            {/* Teacher */}
            <Route element={<RoleGuard roles={['teacher']} />}>
              <Route element={<AppShell />}>
                <Route path="/teacher" element={<TeacherDashboard />} />
                <Route path="/teacher/students" element={<TeacherStudentsPage />} />
                <Route path="/teacher/journey" element={<TeacherJourneyPage />} />
                <Route path="/teacher/reports" element={<TeacherReportsPage />} />
              </Route>
            </Route>

            {/* Student */}
            <Route element={<RoleGuard roles={['student']} />}>
              <Route element={<AppShell />}>
                <Route path="/student" element={<StudentDashboard />} />
                <Route path="/student/journey" element={<StudentJourneyPage />} />
                <Route path="/student/grades" element={<StudentGradesPage />} />
                <Route path="/student/teacher" element={<StudentTeacherPage />} />
              </Route>
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
      <Toaster position="top-center" richColors />
    </QueryClientProvider>
  )
}

export default App
