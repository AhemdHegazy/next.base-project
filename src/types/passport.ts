/** The six dynamic values an admin can place on the inner passport image. */
export type PassportFieldKey = 'student_name' | 'domain' | 'school' | 'city' | 'role' | 'future_path';

/** A small fixed set of Arabic faces available as both web fonts and embedded PDF TTFs. */
export type PassportFont = 'amiri' | 'tajawal' | 'cairo';

export type PassportAlign = 'right' | 'center' | 'left';

/**
 * One placed field on the inner image. All coordinates are resolution-independent
 * percentages so the same numbers drive the React overlay and the mPDF blade:
 * - `x`,`y`: 0–100, percent of the image (anchor point of the text box).
 * - `font_pct`: font size as percent of image height.
 */
export interface FieldPosition {
  key: PassportFieldKey;
  x: number;
  y: number;
  font_pct: number;
  color: string;
  align: PassportAlign;
  font: PassportFont;
}

export const PASSPORT_FIELD_LABELS: Record<PassportFieldKey, string> = {
  student_name: 'اسم الطالب',
  domain: 'المجال',
  school: 'المدرسة',
  city: 'المدينة',
  role: 'الدور',
  future_path: 'المسار المستقبلي',
};

export const PASSPORT_FIELD_KEYS: PassportFieldKey[] = [
  'student_name', 'domain', 'school', 'city', 'role', 'future_path',
];

export const PASSPORT_FONTS: { value: PassportFont; label: string }[] = [
  { value: 'amiri', label: 'أميري (نسخ)' },
  { value: 'tajawal', label: 'تجوّل' },
  { value: 'cairo', label: 'القاهرة' },
];

/** Defaults applied when a field is first dropped onto the stage. */
export const DEFAULT_FIELD_POSITION: Omit<FieldPosition, 'key'> = {
  x: 50,
  y: 50,
  font_pct: 3.2,
  color: '#1a1a1a',
  align: 'right',
  font: 'amiri',
};

export interface PassportDesignRecord {
  id: number;
  cover_color: string | null;
  cover_image_url: string | null;
  inner_image_url: string | null;
  badge_image_url: string | null;
  field_positions: FieldPosition[];
}

export interface PassportDesignCategoryEntry {
  category: {
    id: number;
    name_ar: string;
    name_en: string;
    /** The domain's own colour — see the categories admin page. */
    color?: string | null;
  };
  design: PassportDesignRecord | null;
}

/**
 * The `design` block surfaced on the student & public passport endpoints — the
 * images + placement the client renders with PassportRender. Null when the
 * passport's category has no design on the active journey.
 */
export interface PassportDesignBlock {
  cover_image_url: string | null;
  inner_image_url: string | null;
  badge_image_url: string | null;
  cover_color: string | null;
  field_positions: FieldPosition[];
}

/** The six flat values the passport endpoints place on the inner image. */
export interface PassportValues {
  student_name: string;
  domain: string;
  school: string;
  city: string;
  role: string;
  future_path: string;
}

/** One skill-domain's passport & badge tallies, from PassportStats::byCategory. */
export interface PassportCategoryStat {
  category_id: number;
  name_ar: string;
  color: string | null;
  passports_count: number;
  badges_count: number;
}

/**
 * Passport/badge counters surfaced on the admin, manager and teacher journey
 * overviews — totals plus a per-domain breakdown, scoped to that role's students.
 */
export interface PassportStatsData {
  totals: { passports_total: number; badges_total: number };
  categories: PassportCategoryStat[];
}

/** Used only when a domain has no colour of its own yet. */
export const PASSPORT_FALLBACK_COLOR = '#1F6B4C';

export interface StudentPassport {
  uuid: string;
  score_percentage: number;
  total_score?: number | null;
  has_badge?: boolean;
  /** True whenever a passport record exists (the endpoint returns null when it doesn't). */
  has_passport?: boolean;
  /** The is_celebrated gate: 0 = nothing shown, 1 = passport shown, 2 = badge shown. */
  celebration_level?: number;
  /** What the client should celebrate right now, computed server-side from the gate. */
  pending_celebration?: 'passport' | 'badge' | null;
  /** Passport cover image (the header thumbnail); mirrors design.cover_image_url. */
  cover_image_url?: string | null;
  issued_at?: string | null;
  category?: { id: number; name_ar: string } | null;
  fields: {
    student_name?: string;
    school?: string;
    city?: string;
    domain?: string;
    future_path?: string;
    role?: string;
  };
  pdf_url?: string | null;
  badge_url?: string | null;
  public_url: string;
  design?: PassportDesignBlock | null;
  values?: PassportValues;
}