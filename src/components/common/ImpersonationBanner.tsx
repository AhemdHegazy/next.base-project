/**
 * Sticky banner shown at the top of the page when an admin is
 * impersonating another user. Provides a one-click "Back to admin"
 * escape so the admin can always return to their own session.
 *
 * Rendered unconditionally in App.tsx — the banner hides itself
 * when `isImpersonating` is false.
 */

import { ArrowLeft, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';

export function ImpersonationBanner() {
  const { isImpersonating, impersonatingAdminName, user, stopImpersonating } = useAuth();

  if (!isImpersonating) return null;

  return (
    <div className="sticky top-0 z-[100] flex items-center justify-center gap-3 bg-amber-500 px-4 py-2 text-sm font-medium text-amber-950 shadow-md">
      <ShieldAlert className="h-4 w-4 flex-shrink-0" />
      <span>
        You are viewing as <strong>{user?.name ?? 'another user'}</strong>
        {impersonatingAdminName && (
          <> (logged in as {impersonatingAdminName})</>
        )}
      </span>
      <Button
        variant="outline"
        size="sm"
        onClick={stopImpersonating}
        className="ml-2 border-amber-700 bg-amber-600 text-white hover:bg-amber-700 hover:text-white"
      >
        <ArrowLeft className="mr-1 h-3 w-3" />
        Back to admin
      </Button>
    </div>
  );
}
