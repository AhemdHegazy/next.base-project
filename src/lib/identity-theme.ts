/**
 * Maps a student's status to their identity chrome — the animated header/sidebar
 * theme class (defined in index.css) and the role subtitle in the top bar.
 *
 * Level is derived from the achievement flags (`hasBadge ? 2 : hasPassport ? 1 : 0`)
 * rather than the acknowledged `celebration_level`, so the identity shows the moment
 * the artifact is issued — before the celebration (C2) is dismissed. Badge wins.
 */
export function identityThemeClass(level: number): string {
  if (level >= 2) return 'identity-badge';
  if (level >= 1) return 'identity-passport';
  return '';
}

export function studentRoleLabel(level: number): string {
  if (level >= 2) return 'المعرفة بمهارات المستقبل';
  if (level >= 1) return 'جواز المعرفة';
  return 'طالب';
}
