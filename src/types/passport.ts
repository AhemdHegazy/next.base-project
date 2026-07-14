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
  };
  design: PassportDesignRecord | null;
}

export const PASSPORT_DEFAULT_COLORS: Record<number, string> = {
  1: '#1F6B4C',
  2: '#1B2A4A',
  3: '#7A5A1E',
  4: '#6E1F2A',
};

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