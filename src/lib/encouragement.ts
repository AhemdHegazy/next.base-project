/**
 * A short Arabic encouragement line derived from a score ratio — the fallback shown
 * under a completed activity when the facilitator left no `teacher_note_ar`. The
 * real note always wins when present; this only fills the gap so every approved
 * activity carries an encouraging message.
 */
export function encouragement(awarded: number, upper?: number | null): string {
  if (!upper || upper <= 0) return 'أحسنت! خطوة جديدة في رحلتك 🌱';

  const ratio = awarded / upper;
  if (ratio >= 0.9) return 'أداء رائع! 🌟';
  if (ratio >= 0.75) return 'عمل ممتاز، واصل التألّق ✨';
  if (ratio >= 0.5) return 'خطوة جيدة نحو الأمام 💪';
  return 'بداية طيبة، واصل التقدّم 🌱';
}
