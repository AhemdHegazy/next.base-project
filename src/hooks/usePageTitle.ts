/**
 * Sync `document.title` with the active page title.
 *
 * Every layout (`AdminLayout`, `UserLayout`) calls this with whatever
 * `title` prop it received from the page — the result is that the
 * browser tab reads, e.g., "My profile · Rigid ERP" while the user is
 * on `/me`, instead of the stale pre-login "Rigid ERP | Admin Login"
 * that lingers until something else actively resets it.
 *
 * Pass `null` or an empty string and you get just the site name —
 * useful for routes that don't have a specific heading.
 */
import { useEffect } from 'react';

const SITE_NAME = 'Rigid ERP';

export function usePageTitle(title?: string | null) {
  useEffect(() => {
    const trimmed = title?.trim();
    const next = trimmed ? `${trimmed} · ${SITE_NAME}` : SITE_NAME;
    // Cap at 60 chars to match what the SEO component already enforces —
    // keeps long page titles from overflowing the browser tab.
    document.title = next.length > 60 ? next.slice(0, 57) + '...' : next;
  }, [title]);
}
