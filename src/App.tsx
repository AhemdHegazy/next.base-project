import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { AuthRouteGuard } from "@/components/AuthRouteGuard";
import { SEO } from "@/components/SEO";

import Auth from "./pages/Auth";
import ResetPassword from "./pages/ResetPassword";
import VerifyPhone from "./pages/VerifyPhone";
import NotFound from "./pages/NotFound";

// Admin pages
import AdminLogin from "./pages/admin/Login";
import AdminDashboard from "./pages/admin/Dashboard";
import AdminUsers from "./pages/admin/Users";
import AdminNewUser from "./pages/admin/NewUser";
import AdminUsersPage from "./pages/admin/AdminUsers";
import NewAdminUser from "./pages/admin/NewAdminUser";
import { AdminRouteGuard } from "@/components/admin/AdminRouteGuard";

// Configure React Query with proper caching to prevent duplicate requests
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000, // 5 minutes - data is fresh for 5 minutes
      gcTime: 10 * 60 * 1000, // 10 minutes (formerly cacheTime)
      refetchOnWindowFocus: false, // Don't refetch on window focus
      refetchOnMount: false, // Don't refetch on mount if data exists
      refetchOnReconnect: false, // Don't refetch on reconnect
      retry: 1, // Only retry once on failure
    },
  },
});

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <BrowserRouter>
        <AuthProvider>
          <SEO />
          <Toaster />
          <Sonner />
          <Routes>
            {/* Default route - redirect to admin dashboard if authenticated, otherwise to auth */}
            <Route path="/" element={<AdminRouteGuard><AdminDashboard /></AdminRouteGuard>} />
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

            {/* Catch-all route */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
