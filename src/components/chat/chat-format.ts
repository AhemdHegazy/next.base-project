import { format, isToday, isYesterday, isSameDay } from 'date-fns';

/** Arabic month names, written out rather than pulling a whole date-fns locale in. */
const MONTHS_AR = [
  'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر',
];

export const toDate = (iso: string): Date => new Date(iso);

/** Clock label under a bubble. */
export const messageTime = (iso: string): string => {
  const d = toDate(iso);
  return Number.isNaN(d.getTime()) ? '' : format(d, 'HH:mm');
};

/** The pill that separates one day from the next inside a thread. */
export const dayLabel = (iso: string): string => {
  const d = toDate(iso);
  if (Number.isNaN(d.getTime())) return '';
  if (isToday(d)) return 'اليوم';
  if (isYesterday(d)) return 'أمس';
  return `${d.getDate()} ${MONTHS_AR[d.getMonth()]} ${d.getFullYear()}`;
};

export const isNewDay = (iso: string, previousIso?: string): boolean => {
  if (!previousIso) return true;
  const a = toDate(iso);
  const b = toDate(previousIso);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return false;
  return !isSameDay(a, b);
};

/** Relative stamp for the roster, WhatsApp style: time today, "أمس", then a date. */
export const rosterTime = (iso: string | null): string => {
  if (!iso) return '';
  const d = toDate(iso);
  if (Number.isNaN(d.getTime())) return '';
  if (isToday(d)) return format(d, 'HH:mm');
  if (isYesterday(d)) return 'أمس';
  return `${d.getDate()}/${d.getMonth() + 1}`;
};

/** m:ss for a voice note. */
export const formatDuration = (totalSeconds: number): string => {
  const safe = Math.max(0, Math.floor(totalSeconds || 0));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
};

/** Human file size — the label under a file bubble. */
export const formatFileSize = (bytes: number | null): string => {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} ب`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} ك.ب`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} م.ب`;
};

/** Two initials for the monogram avatar. */
export const initials = (name: string): string =>
  name.trim().split(/\s+/).slice(0, 2).map((w) => w[0] ?? '').join('') || '؟';

/**
 * Split a message body into plain text and bare URLs so the bubble can render
 * links without `dangerouslySetInnerHTML`.
 */
export type BodySegment = { text: string; href?: string };

const URL_PATTERN = /(https?:\/\/[^\s<>"']+)/g;

export const splitLinks = (body: string): BodySegment[] => {
  const segments: BodySegment[] = [];
  let lastIndex = 0;

  for (const match of body.matchAll(URL_PATTERN)) {
    const start = match.index ?? 0;
    if (start > lastIndex) segments.push({ text: body.slice(lastIndex, start) });
    segments.push({ text: match[0], href: match[0] });
    lastIndex = start + match[0].length;
  }

  if (lastIndex < body.length) segments.push({ text: body.slice(lastIndex) });
  return segments.length ? segments : [{ text: body }];
};
