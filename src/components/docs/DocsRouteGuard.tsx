/**
 * Docs route guard.
 *
 * `/docs` is reachable by **every** authenticated role (admin, manager,
 * accountant, engineer). Unlike `AdminRouteGuard` (which is admin/manager/
 * user only and canonicalises the URL area) or `AccountantRouteGuard`
 * (accountant only), this guard passes any signed-in user and bounces
 * guests to the public landing — there's no docs-specific role boundary.
 */
import { type ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { DocsLangProvider } from '@/contexts/DocsLangContext';

export function DocsRouteGuard({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="space-y-3 text-center">
          <Loader2 className="mx-auto h-8 w-8 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground">Loading…</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/" replace />;
  }

  // The docs language provider lives here (above the page body) so the
  // page-level components can read the active language before the docs
  // toolbar mounts. A single source of truth — `DocsLayout` does not add
  // its own provider.
  return <DocsLangProvider>{children}</DocsLangProvider>;
}
