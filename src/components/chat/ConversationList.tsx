import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import type { ChatConversationRow } from '@/types/chat';
import { initials, rosterTime } from './chat-format';

interface ConversationListProps {
  rows: ChatConversationRow[];
  loading?: boolean;
  selectedId?: number | null;
  onSelect: (studentId: number) => void;
  /** The popover peek hides the search field and shows only live threads. */
  compact?: boolean;
}

/**
 * The teacher's roster, not an inbox.
 *
 * The API returns every assigned student, so this list splits into students who
 * have a thread and students who have never written. That second group is real
 * information for a facilitator — it says who has not reached out yet — which is
 * why it stays visible instead of being filtered away.
 */
export function ConversationList({ rows, loading, selectedId, onSelect, compact }: ConversationListProps) {
  const [query, setQuery] = useState('');

  const { active, quiet } = useMemo(() => {
    const term = query.trim().toLowerCase();
    const matched = term
      ? rows.filter((r) => r.student.name.toLowerCase().includes(term))
      : rows;

    return {
      active: matched.filter((r) => r.last_message),
      quiet: matched.filter((r) => !r.last_message),
    };
  }, [rows, query]);

  const renderRow = (row: ChatConversationRow) => {
    const unread = row.unread_count > 0;
    const selected = selectedId === row.student.id;

    return (
      <li key={row.student.id}>
        <button
          type="button"
          onClick={() => onSelect(row.student.id)}
          className={cn(
            'w-full flex items-center gap-3 px-3 py-2.5 text-right transition-colors',
            'focus-visible:outline-none focus-visible:bg-muted',
            selected ? 'bg-primary/10' : 'hover:bg-muted/60'
          )}
        >
          <span className={cn(
            'h-10 w-10 shrink-0 rounded-full grid place-items-center text-xs font-bold transition-colors',
            unread ? 'bg-primary text-primary-foreground' : 'bg-primary/10 text-primary'
          )}>
            {initials(row.student.name)}
          </span>

          <span className="flex-1 min-w-0">
            <span className="flex items-baseline justify-between gap-2">
              <span className={cn('text-sm truncate', unread ? 'font-bold' : 'font-medium')}>
                {row.student.name}
              </span>
              {row.last_message_at && (
                <span className={cn(
                  'text-[10px] tabular-nums shrink-0',
                  unread ? 'text-primary font-semibold' : 'text-muted-foreground'
                )}>
                  {rosterTime(row.last_message_at)}
                </span>
              )}
            </span>

            <span className="flex items-center justify-between gap-2 mt-0.5">
              <span className={cn(
                'text-xs truncate',
                unread ? 'text-foreground' : 'text-muted-foreground'
              )}>
                {row.last_message
                  ? `${row.last_message.is_mine ? 'أنت: ' : ''}${row.last_message.preview}`
                  : 'لا توجد رسائل'}
              </span>
              {unread && (
                <span className="min-w-[18px] h-[18px] shrink-0 rounded-full bg-destructive text-destructive-foreground text-[10px] font-bold flex items-center justify-center px-1 leading-none">
                  {row.unread_count > 99 ? '99+' : row.unread_count}
                </span>
              )}
            </span>
          </span>
        </button>
      </li>
    );
  };

  if (loading) {
    return (
      <div className="p-3 space-y-3 w-full">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="flex items-center gap-3">
            <Skeleton className="h-10 w-10 rounded-full shrink-0" />
            <div className="flex-1 space-y-1.5">
              <Skeleton className="h-3.5 w-1/3" />
              <Skeleton className="h-3 w-2/3" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <p className="w-full px-6 py-12 text-center text-sm text-muted-foreground">
        لا يوجد طلاب معيّنون لك بعد.
      </p>
    );
  }

  return (
    // `w-full` is load-bearing: the roster's wrapper is a flex container, so
    // without it this shrinks to content width and the rows stop short of the
    // column edge (visible in RTL as dead space on the left).
    <div dir="rtl" className="flex flex-col min-h-0 w-full">
      {!compact && (
        <div className="p-3 shrink-0">
          <div className="relative">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ابحث عن طالب"
              className="pr-9 h-9 rounded-full"
            />
          </div>
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-y-auto">
        {active.length === 0 && quiet.length === 0 && (
          <p className="px-6 py-10 text-center text-sm text-muted-foreground">لا نتائج مطابقة.</p>
        )}

        {active.length > 0 && (
          <ul className="divide-y divide-border/60">{active.map(renderRow)}</ul>
        )}

        {!compact && quiet.length > 0 && (
          <>
            <p className="px-3 pt-4 pb-1.5 text-[11px] font-semibold text-muted-foreground/70">
              لم تبدأ المحادثة بعد
            </p>
            <ul className="divide-y divide-border/60">{quiet.map(renderRow)}</ul>
          </>
        )}

        {compact && active.length === 0 && (
          <p className="px-6 py-10 text-center text-sm text-muted-foreground">
            لا توجد محادثات بعد.
          </p>
        )}
      </div>
    </div>
  );
}
