import { lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'sonner'
import RoleGuard from '@/components/shared/RoleGuard'

const LandingPage = lazy(() => import('@/pages/public/LandingPage'))
const LoginPage = lazy(() => import('@/pages/auth/LoginPage'))
const ForgotPasswordPage = lazy(() => import('@/pages/auth/ForgotPasswordPage'))
const ResetPasswordPage = lazy(() => import('@/pages/auth/ResetPasswordPage'))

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
            {/* Public auth routes */}
            <Route path="/login" element={<LoginPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />

            {/* Protected role routes (shells added in later phases) */}
            <Route element={<RoleGuard roles={['admin']} />}>
              <Route path="/admin/*" element={<div className="p-8">Admin Dashboard</div>} />
            </Route>
            <Route element={<RoleGuard roles={['manager']} />}>
              <Route path="/manager/*" element={<div className="p-8">Manager Dashboard</div>} />
            </Route>
            <Route element={<RoleGuard roles={['teacher']} />}>
              <Route path="/teacher/*" element={<div className="p-8">Teacher Dashboard</div>} />
            </Route>
            <Route element={<RoleGuard roles={['student']} />}>
              <Route path="/student/*" element={<div className="p-8">Student Dashboard</div>} />
            </Route>

            <Route path="/" element={<LandingPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
      <Toaster position="top-center" richColors />
    </QueryClientProvider>
  )
}

export default App
