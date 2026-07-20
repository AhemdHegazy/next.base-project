import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { driver, type Driver, type DriveStep } from 'driver.js';
import 'driver.js/dist/driver.css';
import { useAuth } from '@/contexts/AuthContext';
import { getTourSeen, markTourSeen } from '@/services/tourApiService';
import { pagesForRole, isInRoleArea, type TourPage } from './tourContent';

/**
 * Drives the guided onboarding walkthrough — a continuous, page-spanning tour.
 *
 * The tour runs the current page's driver.js steps, then navigates to the next
 * page and continues, until every page in the role's list is covered. It runs
 * once automatically on the first login (per account, tracked server-side) and
 * can be replayed anytime via {@link useOnboarding}().startWalkthrough().
 *
 * Only students, managers and teachers have a walkthrough — admins have none, so
 * the provider is inert for them.
 */

interface OnboardingContextValue {
  /** (Re)starts the walkthrough from the first page. */
  startWalkthrough: () => void;
  /** Whether the walkthrough is currently running. */
  active: boolean;
  /** Whether the current role has a walkthrough at all (false for admin). */
  hasTour: boolean;
}

const OnboardingContext = createContext<OnboardingContextValue | undefined>(undefined);

/** True when a step has no anchor, or its anchor exists and is actually visible. */
function isStepVisible(step: DriveStep): boolean {
  const selector = typeof step.element === 'string' ? step.element : null;
  if (!selector) return true; // centered step
  const el = document.querySelector<HTMLElement>(selector);
  // offsetParent is null for display:none — skips the desktop sidebar on mobile.
  return !!el && el.offsetParent !== null;
}

export function OnboardingProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const role = user?.role;
  const pages = useMemo(() => pagesForRole(role), [role]);

  const [active, setActive] = useState(false);

  // Refs so the async driver callbacks always read the latest values without
  // re-subscribing effects.
  const pagesRef = useRef<TourPage[]>(pages);
  pagesRef.current = pages;
  const indexRef = useRef(0);          // current page in the walkthrough
  const driverRef = useRef<Driver | null>(null);
  const outcomeRef = useRef<'finished' | 'dismissed'>('dismissed');
  const runTokenRef = useRef(0);       // invalidates in-flight page runs
  const seenCheckedRef = useRef(false); // first-run status fetched this session
  const seenMarkedRef = useRef(false);  // "seen" POSTed this session

  const markSeenOnce = useCallback(() => {
    if (seenMarkedRef.current) return;
    seenMarkedRef.current = true;
    markTourSeen().catch(() => { /* non-blocking */ });
  }, []);

  const teardown = useCallback(() => {
    runTokenRef.current += 1; // cancel any pending page run
    driverRef.current?.destroy();
    driverRef.current = null;
    setActive(false);
  }, []);

  const finishAll = useCallback(() => {
    markSeenOnce();
    seenCheckedRef.current = true; // don't auto-start again this session
    teardown();
  }, [markSeenOnce, teardown]);

  const advance = useCallback(() => {
    const next = indexRef.current + 1;
    if (next >= pagesRef.current.length) {
      finishAll();
      return;
    }
    indexRef.current = next;
    navigate(pagesRef.current[next].route);
  }, [finishAll, navigate]);

  const startWalkthrough = useCallback(() => {
    if (!pagesRef.current.length) return;
    driverRef.current?.destroy();
    driverRef.current = null;
    indexRef.current = 0;
    runTokenRef.current += 1;
    setActive(true);
    navigate(pagesRef.current[0].route);
  }, [navigate]);

  // Reset when the signed-in account changes, so a fresh account is re-evaluated.
  const userId = user?.id;
  useEffect(() => {
    seenCheckedRef.current = false;
    seenMarkedRef.current = false;
    teardown();
  }, [userId, teardown]);

  // First-run auto-start: once the user has landed inside their app area and the
  // account hasn't seen the walkthrough, kick it off.
  useEffect(() => {
    if (!user || seenCheckedRef.current) return;
    if (!pages.length) return;
    if (!isInRoleArea(role, location.pathname)) return;
    seenCheckedRef.current = true;
    getTourSeen()
      .then((seen) => { if (!seen) startWalkthrough(); })
      .catch(() => { /* on error, don't nag */ });
  }, [user, role, pages.length, location.pathname, startWalkthrough]);

  // The driver loop: whenever we're active and sitting on the expected page, run
  // that page's steps. Re-runs on each navigation as the walkthrough advances.
  // A fresh run token is taken every time and the cleanup invalidates it, so a
  // stale run (React StrictMode's mount double-invoke, or a fast re-navigation)
  // bails before it ever drives a second popover.
  useEffect(() => {
    if (!active) return;
    const list = pagesRef.current;
    if (!list.length) return;
    const idx = indexRef.current;
    const page = list[idx];
    if (!page) { finishAll(); return; }
    if (location.pathname !== page.route) return; // still navigating to this page

    const token = ++runTokenRef.current;
    const cancelled = () => token !== runTokenRef.current;

    const waitFor = (selector: string, timeoutMs: number): Promise<void> =>
      new Promise((resolve) => {
        const started = Date.now();
        const tick = () => {
          if (cancelled() || document.querySelector(selector) || Date.now() - started > timeoutMs) {
            resolve();
            return;
          }
          window.setTimeout(tick, 100);
        };
        tick();
      });

    const delay = (ms: number): Promise<void> =>
      new Promise((resolve) => window.setTimeout(resolve, ms));

    (async () => {
      // Let the page (and any data it fetches) settle before spotlighting it.
      if (page.waitFor) await waitFor(page.waitFor, 2500);
      else await delay(350);
      if (cancelled()) return;

      const steps = page.steps.filter(isStepVisible);
      if (steps.length === 0) { advance(); return; }

      outcomeRef.current = 'dismissed'; // only the "Done" button flips this to finished
      const d = driver({
        // Brand skin lives in index.css under `.driver-popover.journey-tour`.
        popoverClass: 'journey-tour',
        showProgress: true,
        progressText: 'الخطوة {{current}} من {{total}}',
        nextBtnText: 'التالي',
        prevBtnText: 'السابق',
        doneBtnText: 'إنهاء',
        allowClose: true,
        steps,
        onNextClick: () => {
          if (d.isLastStep()) {
            outcomeRef.current = 'finished';
            d.destroy();
          } else {
            d.moveNext();
          }
        },
        onDestroyed: () => {
          driverRef.current = null;
          if (outcomeRef.current === 'finished') advance();
          else finishAll(); // X / ESC / overlay — user opted out
        },
      });
      driverRef.current = d;
      d.drive();
    })();

    return () => { runTokenRef.current += 1; }; // invalidate this run on re-navigation
  }, [active, location.pathname, advance, finishAll]);

  const value = useMemo<OnboardingContextValue>(
    () => ({ startWalkthrough, active, hasTour: pages.length > 0 }),
    [startWalkthrough, active, pages.length],
  );

  return <OnboardingContext.Provider value={value}>{children}</OnboardingContext.Provider>;
}

export function useOnboarding(): OnboardingContextValue {
  const ctx = useContext(OnboardingContext);
  if (!ctx) throw new Error('useOnboarding must be used within an OnboardingProvider');
  return ctx;
}
