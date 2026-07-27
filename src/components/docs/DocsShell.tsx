/**
 * Docs shell wrapper — renders the docs content **inside the current
 * user's existing app shell** so they keep their sidebar, theme switcher
 * and user menu.
 *
 *   admin / manager → AdminLayout  (delegates to ManagerLayout for managers)
 *   accountant      → AccountantLayout
 *   user (engineer) → UserLayout
 *
 * No `title` is passed: each app shell renders a big page title when one
 * is given, and the docs toolbar renders its own bilingual header. The
 * docs area itself is reachable by every authenticated role (see
 * `DocsRouteGuard`).
 */
import { type ReactNode } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { AccountantLayout } from '@/components/layout/AccountantLayout';
import { UserLayout } from '@/components/layout/UserLayout';

export function DocsShell({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const role = user?.role;

  if (role === 'accountant') {
    return <AccountantLayout>{children}</AccountantLayout>;
  }

  // AdminLayout hands managers off to ManagerLayout automatically.
  if (role === 'admin' || role === 'manager') {
    return <AdminLayout>{children}</AdminLayout>;
  }

  // Engineers (`user`) and any unknown role get the engineer shell.
  return <UserLayout>{children}</UserLayout>;
}
