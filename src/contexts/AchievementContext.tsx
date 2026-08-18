/**
 * Achievement Context — the single source of truth for the student's passport /
 * badge status across every student surface (dashboard, journey, header, sidebar).
 *
 * It replaces the old localStorage high-water gate (`use-threshold-celebration.ts`,
 * journey-page only) with the authoritative server gate `celebration_level` (0/1/2)
 * carried on the passport payload. Because the gate lives on the record, a
 * celebration fires exactly once, on any device, whether the student is on the
 * dashboard or the journey.
 *
 * C2 reads `pending` to fire the confetti/badge popup and calls `acknowledge()`
 * once shown; C3 reads the images + `domain`; C4 reads the scores. Nothing
 * downstream re-fetches the passport — they all read this one status.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useLocation } from 'react-router-dom';
import { studentApi } from '@/services/studentApiService';
import type { StudentPassport } from '@/types/passport';

export interface AchievementStatus {
  loading: boolean;
  hasPassport: boolean;
  hasBadge: boolean;
  celebrationLevel: number; // 0 | 1 | 2  (the is_celebrated gate)
  pending: 'passport' | 'badge' | null; // what to celebrate right now
  coverImageUrl: string | null; // passport cover (header thumbnail)
  badgeUrl: string | null; // badge image (header + popup)
  pdfUrl: string | null;
  publicUrl: string | null;
  domain: string | null; // category name_ar
  totalScore: number | null;
  refresh: () => Promise<void>;
  acknowledge: (level: 1 | 2) => Promise<void>; // POST celebrate + advance local state
}

/** The plain, fetched half of the status — `pending`/`loading` are derived on top. */
interface DerivedStatus {
  hasPassport: boolean;
  hasBadge: boolean;
  celebrationLevel: number;
  coverImageUrl: string | null;
  badgeUrl: string | null;
  pdfUrl: string | null;
  publicUrl: string | null;
  domain: string | null;
  totalScore: number | null;
}

const EMPTY_STATUS: DerivedStatus = {
  hasPassport: false,
  hasBadge: false,
  celebrationLevel: 0,
  coverImageUrl: null,
  badgeUrl: null,
  pdfUrl: null,
  publicUrl: null,
  domain: null,
  totalScore: null,
};

/**
 * What celebration is still owed — the exact formula the server uses in
 * PassportController::pendingCelebration, kept here so an optimistic
 * `acknowledge()` recomputes `pending` without waiting on a refetch.
 */
function pendingFor(status: DerivedStatus): 'passport' | 'badge' | null {
  if (!status.hasPassport) return null;
  if (status.hasBadge && status.celebrationLevel < 2) return 'badge';
  if (status.celebrationLevel < 1) return 'passport';
  return null;
}

/** Map the passport endpoint payload (null ⇒ no passport) onto the fetched status. */
function deriveStatus(payload: StudentPassport | null): DerivedStatus {
  if (!payload) return EMPTY_STATUS;

  return {
    hasPassport: payload.has_passport ?? true,
    hasBadge: payload.has_badge ?? false,
    celebrationLevel: payload.celebration_level ?? 0,
    coverImageUrl: payload.cover_image_url ?? payload.design?.cover_image_url ?? null,
    badgeUrl: payload.badge_url ?? payload.design?.badge_image_url ?? null,
    pdfUrl: payload.pdf_url ?? null,
    publicUrl: payload.public_url ?? null,
    domain: payload.category?.name_ar ?? payload.values?.domain ?? null,
    totalScore: payload.total_score ?? null,
  };
}

const AchievementContext = createContext<AchievementStatus | undefined>(undefined);

export function AchievementProvider({ children }: { children: ReactNode }) {
  const location = useLocation();
  const [status, setStatus] = useState<DerivedStatus>(EMPTY_STATUS);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const res = await studentApi.passport.get();
      const payload = res.data as unknown as StudentPassport | null;
      setStatus(deriveStatus(payload));
    } catch (err) {
      // A transient failure shouldn't wipe a known-good status — keep the last one.
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  // Fetch on mount and again whenever the student navigates. Passport/badge
  // issuance runs after the last step approval — without this re-fetch, the
  // dashboard/header keep the empty status from the first page load until F5.
  useEffect(() => {
    void refresh();
  }, [refresh, location.pathname]);

  const acknowledge = useCallback(
    async (level: 1 | 2) => {
      // Optimistically advance the gate (capped by what's earned) so the pending
      // celebration clears at once — `pendingFor` then recomputes: after level 1,
      // a badge holder still shows 'badge'; otherwise it goes null.
      setStatus((prev) => {
        const cap = prev.hasBadge ? 2 : 1;
        const target = Math.min(level, cap);
        return { ...prev, celebrationLevel: Math.max(prev.celebrationLevel, target) };
      });

      try {
        const res = await studentApi.passport.celebrate(level);
        const serverLevel = (res.data as unknown as { celebration_level?: number } | null)
          ?.celebration_level;
        if (typeof serverLevel === 'number') {
          setStatus((prev) => ({
            ...prev,
            celebrationLevel: Math.max(prev.celebrationLevel, serverLevel),
          }));
        }
      } catch (err) {
        // Non-fatal: the server gate is unchanged, so the celebration simply
        // re-fires next load. Reconcile from the source of truth.
        console.error(err);
        void refresh();
      }
    },
    [refresh],
  );

  const value = useMemo<AchievementStatus>(
    () => ({
      loading,
      hasPassport: status.hasPassport,
      hasBadge: status.hasBadge,
      celebrationLevel: status.celebrationLevel,
      pending: pendingFor(status),
      coverImageUrl: status.coverImageUrl,
      badgeUrl: status.badgeUrl,
      pdfUrl: status.pdfUrl,
      publicUrl: status.publicUrl,
      domain: status.domain,
      totalScore: status.totalScore,
      refresh,
      acknowledge,
    }),
    [loading, status, refresh, acknowledge],
  );

  return <AchievementContext.Provider value={value}>{children}</AchievementContext.Provider>;
}

export function useAchievement(): AchievementStatus {
  const context = useContext(AchievementContext);
  if (context === undefined) {
    throw new Error('useAchievement must be used within an AchievementProvider');
  }
  return context;
}
