export interface PassportDesignRecord {
  id: number;
  cover_color: string | null;
  cover_image_url: string | null;
  badge_image_url: string | null;
  default_future_path: string | null;
  default_role: string | null;
  subtitle_ar: string | null;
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

/** Used only when a domain has no colour of its own yet. */
export const PASSPORT_FALLBACK_COLOR = '#1F6B4C';

export interface StudentPassport {
  uuid: string;
  score_percentage: number;
  total_score?: number | null;
  has_badge?: boolean;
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
}