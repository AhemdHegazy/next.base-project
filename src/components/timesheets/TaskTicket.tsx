import { Calendar, ExternalLink } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { cn } from '@/lib/utils';
import { RACI_ROLE_LABELS, type TaskRaciRole } from '@/types/task';
import { formatDuration } from '@/utils/duration';

/**
 * Normalised data a ticket renders from. Built by the caller out of
 * either a full `Task` (from the picker) or the lightweight summary the
 * timesheet resource denormalises onto each allocation — so a logged
 * task still renders even after the user loses RACI visibility.
 */
export interface TaskTicketData {
  id: string;
  title: string;
  projectCode: string | null;
  statusName: string | null;
  statusColor: string | null;
  raciRole?: TaskRaciRole | null;
  dueDate?: string | null;
}

/** RACI role accent — a quiet, consistent colour language across the app. */
const RACI_TINT: Record<TaskRaciRole, string> = {
  responsible: '#2563eb', // accent blue — the doer
  accountable: '#7c3aed', // violet — owns the outcome
  consulted: '#0891b2', // cyan — advises
  informed: '#64748b', // slate — kept in the loop
};

const FALLBACK_COLOR = '#1e3a5f'; // primary

interface TaskTicketProps {
  data: TaskTicketData;
  /** Allocated hours to surface on the ticket, if any. */
  hours?: number | null;
  /** Render a compact single-line variant (used inside the picker list). */
  compact?: boolean;
  onOpenDetail?: () => void;
  className?: string;
}

/**
 * Kanban-style task "ticket" — a status-coloured edge bar, title, code,
 * the current user's RACI role, and due date. Mirrors the look of the
 * cards on `TasksBoard` so the grid and the board speak the same visual
 * language.
 */
export function TaskTicket({ data, hours, compact = false, onOpenDetail, className }: TaskTicketProps) {
  const color = data.statusColor ?? FALLBACK_COLOR;
  const raci = data.raciRole ?? null;

  return (
    <div
      className={cn(
        'group relative overflow-hidden rounded-lg border border-border bg-card',
        'ps-2.5 transition-colors hover:border-primary/30',
        compact ? 'py-1.5 pe-2' : 'p-2.5',
        className,
      )}
    >
      {/* Status colour edge bar — logical-start so it flips in RTL. */}
      <span
        aria-hidden
        className="absolute inset-y-0 start-0 w-1"
        style={{ backgroundColor: color }}
      />

      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1 overflow-hidden">
          <p
            className={cn(
              'break-words font-medium leading-snug text-foreground',
              compact ? 'text-xs' : 'text-sm',
            )}
          >
            {data.title}
          </p>

          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
            {data.projectCode && (
              <span className="max-w-full break-all font-mono font-medium text-foreground/70">
                {data.projectCode}
              </span>
            )}
            {data.statusName && (
              <span className="inline-flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color }} />
                {data.statusName}
              </span>
            )}
            {raci && (
              <span
                className="rounded px-1.5 py-px font-medium"
                style={{ backgroundColor: `${RACI_TINT[raci]}1f`, color: RACI_TINT[raci] }}
                title={`Your role: ${RACI_ROLE_LABELS[raci]}`}
              >
                {RACI_ROLE_LABELS[raci]}
              </span>
            )}
            {!compact && data.dueDate && (
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3 w-3" />
                {format(parseISO(data.dueDate), 'MMM d')}
              </span>
            )}
          </div>
        </div>

        {hours != null && (
          <span className="shrink-0 rounded bg-primary/10 px-1.5 py-0.5 font-mono text-xs font-semibold text-primary tabular-nums">
            {formatDuration(hours)}
          </span>
        )}

        {onOpenDetail && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenDetail();
            }}
            className="shrink-0 rounded p-1 text-muted-foreground opacity-0 transition-opacity hover:bg-muted hover:text-foreground focus:opacity-100 group-hover:opacity-100"
            aria-label="Open task details"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}
