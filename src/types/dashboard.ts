/** One approved, graded activity in the student dashboard / achievements log. */
export interface DashboardActivityLogEntry {
  step_id: number;
  title_ar: string | null;
  grade_awarded: number;
  grade_upper: number | null;
  teacher_note_ar: string | null;
  approved_at: string | null;
}

/** One cumulative point on the progress-over-days chart. */
export interface DashboardTimelinePoint {
  date: string; // YYYY-MM-DD
  points: number; // cumulative approved points up to and including this day
}

/** The payload from `GET /student/dashboard` (Api\Student\DashboardController). */
export interface StudentDashboardData {
  journey: {
    id: number;
    title_ar: string;
    passport_threshold?: number | null;
    badge_threshold?: number | null;
  } | null;
  counts: { total: number; finished: number; awaiting: number; remaining: number };
  points: { earned: number; total: number; percentage: number };
  teacher: { id: number; name: string } | null;
  activity_log: DashboardActivityLogEntry[];
  timeline: DashboardTimelinePoint[];
}
