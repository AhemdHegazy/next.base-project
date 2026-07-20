import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ReactFlow,
  Background,
  BackgroundVariant,
  Handle,
  Position,
  useNodesState,
  useEdgesState,
  type Node,
  type Edge,
  type NodeProps,
  type NodeTypes,
  type XYPosition,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useTheme } from 'next-themes';
import { Check, Clock, Lock, Flag, Trophy } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import type { JourneyPhase, JourneyStation, JourneyStep } from '@/types/journey';
import { STATUS_LABEL, STEP_TYPE_LABELS } from '@/types/journey';
import {
  findCurrentStep,
  isPhaseComplete,
  isStationComplete,
  phaseProgress,
  stepVisualState,
  type CurrentStepRef,
  type StepVisualState,
} from '@/lib/journey-progress';
import { accentFor, type Accent } from '@/lib/journey-accents';

/**
 * The journey's «المسار» tab, rendered as an interactive flow — a boustrophedon
 * snake that lays each logical group (a station with its activities, or a phase's
 * direct activities) on its own line, at most a few activities per row, with
 * straight (orthogonal) connectors coloured by phase, echoing the printed
 * «رحلة المؤثر المهاري» infographic.
 *
 * It shares nothing mutable with JourneyRoadmap (which the admin also renders) —
 * same props, same `stepVisualState`/`findCurrentStep`/`phaseProgress` sources of
 * truth, so the two views can never disagree on what is "done" or "current".
 */
export interface JourneyFlowProps {
  phases: JourneyPhase[];
  /**
   * `progress` (default) = the student's live map: locks, current step, phase rings.
   * `structure` = the admin's read-only preview: every phase (external included),
   * no per-student progress, palette cycling by phase.
   */
  mode?: 'progress' | 'structure';
  onStepClick?: (step: JourneyStep, ctx: { phase: JourneyPhase; station?: JourneyStation }) => void;
}

// ── Layout geometry ──────────────────────────────────────────────────────────
// The pane itself stays LTR (React Flow's layout maths assume it); the RTL reading
// order is produced purely by laying each row out right → left.
const GAP_X = 230; // centre-to-centre horizontal spacing within a row
const ROW_H = 240; // vertical spacing between rows
const CELLS_PER_ROW = 4; // items per row — phases, stations and activities alike
const NEUTRAL = '#94a3b8'; // slate-400 — the endpoints' own hue

const AR_ORDINALS = [
  'الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة', 'السادسة',
  'السابعة', 'الثامنة', 'التاسعة', 'العاشرة', 'الحادية عشرة', 'الثانية عشرة',
];
const stationOrdinal = (n: number): string => `المحطة ${AR_ORDINALS[n - 1] ?? n}`;

/** «٨ ساعات / ساعتان / ساعة» — proper Arabic count forms; drops the API's `.0`. */
function hoursLabel(raw?: number | null): string | null {
  if (raw == null) return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return null;
  if (n === 1) return 'ساعة';
  if (n === 2) return 'ساعتان';
  if (n >= 3 && n <= 10) return `${n} ساعات`;
  return `${n} ساعة`;
}

/** An activity's duration — hours and/or minutes, e.g. «ساعة» or «٣ ساعات و٣٠ دقيقة». */
function durationLabel(hours?: number | null, minutes?: number | null): string | null {
  const h = Number(hours) || 0;
  const m = Number(minutes) || 0;
  const parts: string[] = [];
  if (h > 0) parts.push(hoursLabel(h)!);
  if (m > 0) parts.push(`${m} دقيقة`);
  return parts.length ? parts.join(' و') : null;
}

// ── Node data shapes ─────────────────────────────────────────────────────────
interface PhaseNodeData {
  title: string;
  order: number;
  hours: string | null;
  percent: number;
  approved: number;
  total: number;
  complete: boolean;
  accent: Accent;
  isCurrentPhase: boolean;
  isStructure: boolean;
  isExternal: boolean;
  [key: string]: unknown;
}
interface StationNodeData {
  ordinal: string;
  title: string;
  hours: string | null;
  approved: number;
  total: number;
  done: boolean;
  accent: Accent;
  isStructure: boolean;
  [key: string]: unknown;
}
interface StepNodeData {
  step: JourneyStep;
  state: StepVisualState;
  accent: Accent;
  onClick?: () => void;
  [key: string]: unknown;
}
interface EndpointNodeData {
  label: string;
  kind: 'start' | 'end';
  [key: string]: unknown;
}

// ── Hidden handles ───────────────────────────────────────────────────────────
// Six per node so a connector can enter/leave whichever side the geometry calls
// for (see `edgeHandles`), without any visible port.
const HANDLE_STYLE = { opacity: 0, pointerEvents: 'none' as const, width: 6, height: 6, minWidth: 0, minHeight: 0, border: 0 };
function HiddenHandles() {
  return (
    <>
      <Handle type="target" position={Position.Left} id="tl" isConnectable={false} style={HANDLE_STYLE} />
      <Handle type="target" position={Position.Right} id="tr" isConnectable={false} style={HANDLE_STYLE} />
      <Handle type="target" position={Position.Top} id="tt" isConnectable={false} style={HANDLE_STYLE} />
      <Handle type="source" position={Position.Left} id="sl" isConnectable={false} style={HANDLE_STYLE} />
      <Handle type="source" position={Position.Right} id="sr" isConnectable={false} style={HANDLE_STYLE} />
      <Handle type="source" position={Position.Bottom} id="sb" isConnectable={false} style={HANDLE_STYLE} />
    </>
  );
}

/** The state marker inside a step circle — shape carries meaning, never colour alone. */
function StepMark({ state }: { state: StepVisualState }) {
  switch (state) {
    case 'done':
      return <Check className="h-6 w-6 text-white" strokeWidth={3} />;
    case 'current':
      return <span className="block h-3.5 w-3.5 rounded-full bg-primary" />;
    case 'submitted':
      return <Clock className="h-6 w-6 text-amber-600 dark:text-amber-500" />;
    case 'locked':
      return <Lock className="h-4 w-4 text-muted-foreground/70" />;
    case 'available':
      return <span className="block h-4 w-4 rounded-full border-2 border-foreground/25" />;
    default:
      return <span className="block h-2.5 w-2.5 rounded-full bg-muted-foreground/30" />;
  }
}

// ── Node views ───────────────────────────────────────────────────────────────
// The interactive marker sits centred in a fixed h-20 box so every node type's
// (hidden) side-handles share the same vertical centre — connectors then run dead
// straight between them. Captions hang off the box with `absolute top-full`, so
// they don't shift that centre.

function PhaseNodeView({ data }: NodeProps) {
  const d = data as PhaseNodeData;
  return (
    <div className="relative flex h-20 items-center justify-center" dir="rtl">
      <HiddenHandles />
      <Tooltip>
        <TooltipTrigger asChild>
          {d.isStructure ? (
            // Preview has no per-student progress — a plain accent-bordered milestone
            // rather than an always-empty progress ring.
            <div className={cn('grid h-20 w-20 place-items-center rounded-full border-[3px] bg-card shadow-sm', d.accent.border)}>
              <span className={cn('text-2xl font-bold tabular-nums', d.accent.text)} dir="ltr">{d.order}</span>
            </div>
          ) : (
            <div
              className={cn(
                'relative grid h-20 w-20 place-items-center rounded-full shadow-sm',
                d.isCurrentPhase && cn('ring-4', d.accent.ring),
              )}
              style={{ background: `conic-gradient(${d.accent.raw} ${d.percent}%, hsl(var(--border)) ${d.percent}%)` }}
            >
              <span className="grid h-[68px] w-[68px] place-items-center rounded-full bg-card">
                {d.complete
                  ? <Check className={cn('h-8 w-8', d.accent.text)} strokeWidth={3} />
                  : <span className={cn('text-2xl font-bold tabular-nums', d.accent.text)} dir="ltr">{d.order}</span>}
              </span>
            </div>
          )}
        </TooltipTrigger>
        <TooltipContent side="top" dir="rtl" className="max-w-xs text-right">
          <p className="text-sm font-semibold">{d.title}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            المرحلة {d.order}{d.isExternal ? ' · خارجي' : ''}{d.hours ? ` · ${d.hours}` : ''}
          </p>
          {!d.isStructure && <p className="mt-1 text-xs">{d.approved}/{d.total} نشاط معتمد</p>}
        </TooltipContent>
      </Tooltip>
      <div className="pointer-events-none absolute top-full left-1/2 mt-3 w-52 -translate-x-1/2">
        <div className={cn('rounded-2xl border-2 px-3 py-2 text-center shadow-md backdrop-blur-sm', d.accent.soft, d.accent.border, d.isExternal && 'border-dashed')}>
          <p className="text-[10px] font-medium text-muted-foreground">
            المرحلة {d.order}{d.isExternal ? ' · خارجي' : ''}
          </p>
          <p className={cn('line-clamp-2 text-sm font-bold', d.accent.text)}>{d.title}</p>
          {d.hours && <p className="text-[11px] text-muted-foreground">{d.hours}</p>}
        </div>
      </div>
    </div>
  );
}

function StationNodeView({ data }: NodeProps) {
  const d = data as StationNodeData;
  return (
    <div className="relative flex h-20 items-center justify-center" dir="rtl">
      <HiddenHandles />
      <Tooltip>
        <TooltipTrigger asChild>
          <div
            className={cn(
              // Stations are always accent-tinted cards — never the neutral «muted»
              // of a locked activity — so the three node kinds never look alike.
              'w-48 rounded-2xl border-2 px-4 py-2 text-center shadow-sm',
              d.accent.soft,
              d.accent.border,
              d.done && cn('ring-2 ring-offset-1 ring-offset-background', d.accent.ring),
            )}
          >
            <div className="flex items-center justify-center gap-1.5">
              <span className={cn('h-2 w-2 shrink-0 rounded-full', d.accent.dot)} aria-hidden />
              <span className="text-xs font-medium text-muted-foreground">{d.ordinal}</span>
              {d.done && <Check className={cn('h-3.5 w-3.5 shrink-0', d.accent.text)} strokeWidth={3} aria-label="محطة مكتملة" />}
            </div>
            <p className="line-clamp-2 text-sm font-bold text-foreground/90">{d.title}</p>
            {d.hours && <p className="text-xs text-muted-foreground">{d.hours}</p>}
          </div>
        </TooltipTrigger>
        <TooltipContent side="top" dir="rtl" className="max-w-xs text-right">
          <p className="text-sm font-semibold">{d.ordinal} — {d.title}</p>
          {d.hours && <p className="mt-0.5 text-xs text-muted-foreground">{d.hours}</p>}
          {d.isStructure
            ? <p className="mt-1 text-xs text-muted-foreground">{d.total} نشاط</p>
            : <p className="mt-1 text-xs">{d.approved}/{d.total} نشاط معتمد</p>}
        </TooltipContent>
      </Tooltip>
    </div>
  );
}

function StepNodeView({ data }: NodeProps) {
  const d = data as StepNodeData;
  const { step, state, accent } = d;
  const clickable = !step.is_locked && !!d.onClick;
  const duration = durationLabel(step.duration_hours, step.duration_minutes);
  const typeLabel = STEP_TYPE_LABELS[step.type] ?? 'نشاط';
  const statusLabel = step.submission?.status ? STATUS_LABEL[step.submission.status] : null;

  const marker = (
    <span
      className={cn(
        'relative flex h-16 w-16 items-center justify-center rounded-full border-[3px] transition-all duration-200',
        // Each state carries a distinct fill — completed vs current vs locked must
        // never read the same at a glance.
        state === 'done' && cn(accent.fill, 'shadow-md'),
        state === 'current' && 'journey-node-pulse border-primary bg-primary/10 shadow-lg ring-4 ring-primary/25 dark:bg-primary/20',
        state === 'submitted' && 'border-amber-400 bg-amber-100 shadow-sm dark:border-amber-500 dark:bg-amber-950/50',
        state === 'available' && cn(accent.border, accent.soft, 'shadow-sm'),
        state === 'locked' && 'border-dashed border-border bg-muted/50 shadow-none',
        state === 'upcoming' && 'border-border bg-muted/25 shadow-none',
      )}
    >
      <StepMark state={state} />
    </span>
  );

  return (
    <div className="relative flex h-20 items-center justify-center" dir="rtl">
      <HiddenHandles />
      <Tooltip>
        <TooltipTrigger asChild>
          {clickable ? (
            <button
              type="button"
              onClick={d.onClick}
              aria-label={step.title_ar}
              className="rounded-full transition-transform duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
            >
              {marker}
            </button>
          ) : (
            <div aria-label={step.title_ar} aria-disabled className="opacity-60">{marker}</div>
          )}
        </TooltipTrigger>
        <TooltipContent side="top" dir="rtl" className="max-w-xs text-right">
          <p className="text-sm font-semibold">{step.title_ar}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {typeLabel}{duration ? ` · ${duration}` : ''}
          </p>
          {step.criterion_upper_ar && (
            <p className="mt-1 text-xs leading-relaxed">{step.criterion_upper_ar}</p>
          )}
          {statusLabel && <p className="mt-1 text-[11px] font-medium text-primary">{statusLabel}</p>}
          {step.is_locked && <p className="mt-1 text-[11px] text-muted-foreground">مقفل — أكمل النشاط السابق</p>}
        </TooltipContent>
      </Tooltip>
      <div className="pointer-events-none absolute top-full left-1/2 mt-3 w-44 -translate-x-1/2">
        <div className="rounded-lg border border-border/60 bg-card/90 px-2 py-1 text-center shadow-sm backdrop-blur-sm">
          <p className={cn('line-clamp-2 text-[13px] leading-tight', state === 'current' ? 'font-bold text-foreground' : 'font-medium text-foreground/85')}>
            {step.title_ar}
          </p>
          {duration && <span className="mt-0.5 block text-[11px] text-muted-foreground">{duration}</span>}
        </div>
      </div>
    </div>
  );
}

function EndpointNodeView({ data }: NodeProps) {
  const d = data as EndpointNodeData;
  return (
    <div className="relative flex h-20 items-center justify-center" dir="rtl">
      <HiddenHandles />
      <div
        className={cn(
          'flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-bold shadow',
          d.kind === 'start'
            ? 'border-primary bg-primary text-primary-foreground'
            : 'border-foreground bg-foreground text-background',
        )}
      >
        {d.kind === 'start' ? <Flag className="h-4 w-4" /> : <Trophy className="h-4 w-4" />}
        {d.label}
      </div>
    </div>
  );
}

// Module scope: a stable reference so React Flow doesn't re-register on every render.
const nodeTypes: NodeTypes = {
  phaseNode: PhaseNodeView,
  stationNode: StationNodeView,
  stepNode: StepNodeView,
  endpointNode: EndpointNodeView,
};

// ── Flow construction ────────────────────────────────────────────────────────

type RawNode = {
  id: string;
  type: keyof typeof nodeTypes;
  data: Record<string, unknown>;
  accentRaw: string;
};

/** Which sides an edge attaches to — kept horizontal within a row, vertical on turns. */
function edgeHandles(src: XYPosition, tgt: XYPosition): { sourceHandle: string; targetHandle: string } {
  if (src.y === tgt.y) {
    return src.x > tgt.x
      ? { sourceHandle: 'sl', targetHandle: 'tr' } // same row, running left (RTL)
      : { sourceHandle: 'sr', targetHandle: 'tl' }; // same row, running right
  }
  return { sourceHandle: 'sb', targetHandle: 'tt' }; // dropping straight to the next row
}

/**
 * Flatten the journey into one ordered stream of cells, then lay them out
 * CELLS_PER_ROW to a line as a boustrophedon snake.
 *
 * Phases, stations and activities all count equally: START + the phase milestone
 * lead a short header row, then every following row holds four cells — a station
 * grouped with the activities that come after it. Each row begins directly below
 * where the previous ended, alternating direction, so every turn is a clean
 * vertical and every in-row link a clean horizontal.
 */
function buildFlow(
  phases: JourneyPhase[],
  current: CurrentStepRef | null,
  reduced: boolean,
  mode: 'progress' | 'structure',
  onStepClick: JourneyFlowProps['onStepClick'],
): { nodes: Node[]; edges: Edge[]; rowCount: number } {
  const structure = mode === 'structure';
  // The admin/teacher/manager preview shows the whole shape, external phases and
  // all; the student only ever sees the phases they actually travel.
  const visible = (structure ? phases : phases.filter((p) => !p.is_external)).sort((a, b) => a.order - b.order);

  const makeStep = (step: JourneyStep, phase: JourneyPhase, station: JourneyStation | undefined, accent: Accent): RawNode => {
    // Structure preview carries no per-student progress: every activity reads as an
    // open node, and all are clickable to inspect their detail.
    const state = structure ? 'available' : stepVisualState(step, current?.stepId === step.id);
    const clickable = (structure || !step.is_locked) && !!onStepClick;
    return {
      id: `step-${step.id}`,
      type: 'stepNode',
      accentRaw: accent.raw,
      data: { step, state, accent, onClick: clickable ? () => onStepClick?.(step, { phase, station }) : undefined },
    };
  };

  // Flatten the whole journey into a single ordered stream of cells — phases,
  // stations and activities all count the same — in reading order.
  const flat: RawNode[] = [];
  flat.push({ id: 'start', type: 'endpointNode', accentRaw: NEUTRAL, data: { label: 'البداية', kind: 'start' } });

  visible.forEach((phase, pi) => {
    const prog = phaseProgress(phase);
    const phaseAccent = accentFor(pi);
    flat.push({
      id: `phase-${phase.id}`,
      type: 'phaseNode',
      accentRaw: phaseAccent.raw,
      data: {
        title: phase.title_ar,
        order: phase.order,
        hours: hoursLabel(phase.duration_hours),
        percent: prog.percent,
        approved: prog.approved,
        total: prog.total,
        complete: isPhaseComplete(phase),
        accent: phaseAccent,
        isCurrentPhase: current?.phaseId === phase.id,
        isStructure: structure,
        isExternal: !!phase.is_external,
      },
    });

    [...phase.stations].sort((a, b) => a.order - b.order).forEach((station, si) => {
      // Students see one phase, so their stations cycle the palette to stay legible;
      // the preview shows every phase, so its stations inherit the phase's own hue.
      const stationAccent = accentFor(structure ? pi : si);
      const approved = station.steps.filter((s) => s.submission?.status === 'approved').length;
      flat.push({
        id: `station-${station.id}`,
        type: 'stationNode',
        accentRaw: stationAccent.raw,
        data: {
          ordinal: stationOrdinal(si + 1),
          title: station.title_ar,
          hours: hoursLabel(station.duration_hours),
          approved,
          total: station.steps.length,
          done: isStationComplete(station),
          accent: stationAccent,
          isStructure: structure,
        },
      });
      [...station.steps].sort((a, b) => a.order - b.order).forEach((step) => flat.push(makeStep(step, phase, station, stationAccent)));
    });

    [...(phase.activities ?? [])]
      .sort((a, b) => a.order - b.order)
      .forEach((step) => flat.push(makeStep(step, phase, undefined, phaseAccent)));
  });

  flat.push({ id: 'end', type: 'endpointNode', accentRaw: NEUTRAL, data: { label: 'النهاية', kind: 'end' } });

  // Lay CELLS_PER_ROW cells to a line. START + the phase milestone lead a short
  // header row; from the first station on, every row holds four cells — a station
  // grouped with the activities that follow it — wrapping in a serpentine. So a
  // station's trailing activity naturally opens the next row beside the next station.
  const firstPhaseIdx = flat.findIndex((c) => c.type === 'phaseNode');
  const headerEnd = firstPhaseIdx >= 0 ? firstPhaseIdx + 1 : Math.min(flat.length, CELLS_PER_ROW);
  const rows: RawNode[][] = [flat.slice(0, headerEnd)];
  for (let i = headerEnd; i < flat.length; i += CELLS_PER_ROW) {
    rows.push(flat.slice(i, i + CELLS_PER_ROW));
  }

  // Snake placement: alternate direction; each row starts below the previous row's
  // last node, so consecutive nodes are always either same-row (horizontal) or
  // stacked (vertical) — never diagonal.
  const nodes: Node[] = [];
  const posById = new Map<string, XYPosition>();
  let anchorX = 0;
  // Lay the first (START + phase) row left → right, so the snake's first *activity*
  // row — and every odd row — reads right → left, and the whole path begins in the
  // top-right corner: the natural entry point for an Arabic reader.
  let dir = 1;
  rows.forEach((rowNodes, r) => {
    const y = r * ROW_H;
    rowNodes.forEach((rn, c) => {
      const pos = { x: anchorX + dir * c * GAP_X, y };
      nodes.push({ id: rn.id, type: rn.type, position: pos, data: rn.data, draggable: false });
      posById.set(rn.id, pos);
    });
    anchorX += dir * (rowNodes.length - 1) * GAP_X; // land the next row below the last node
    // A single-node row (a wrapped last activity) only turns the corner — it covers
    // no width, so it must NOT consume a direction flip, or the snake would march off
    // in one direction instead of alternating.
    if (rowNodes.length > 1) dir = -dir;
  });

  // Travel frontier (flat sequence): everything before the current step reads as a
  // solid, travelled track; the edge landing on it animates; the rest is dotted and
  // ahead. No current step but every step done → the whole path reads travelled.
  const stepFlat = flat.filter((r) => r.type === 'stepNode');
  const currentIdx = flat.findIndex((r) => r.type === 'stepNode' && (r.data as StepNodeData).state === 'current');
  const allDone = stepFlat.length > 0 && stepFlat.every((r) => (r.data as StepNodeData).state === 'done');
  const frontier = currentIdx >= 0 ? currentIdx : allDone ? flat.length : -1;

  const edges: Edge[] = [];
  for (let i = 0; i < flat.length - 1; i++) {
    const src = flat[i];
    const tgt = flat[i + 1];
    const sp = posById.get(src.id);
    const tp = posById.get(tgt.id);
    if (!sp || !tp) continue;

    const targetIdx = i + 1;
    const travelled = frontier >= 0 && targetIdx < frontier;
    const arriving = frontier >= 0 && targetIdx === frontier;
    const stroke = src.accentRaw;

    edges.push({
      id: `e-${src.id}-${tgt.id}`,
      source: src.id,
      target: tgt.id,
      ...edgeHandles(sp, tp),
      type: 'smoothstep',
      animated: arriving && !reduced,
      style: travelled
        ? { stroke, strokeWidth: 4 }
        : arriving
          ? { stroke, strokeWidth: 4, strokeDasharray: '8 6' }
          : { stroke, strokeWidth: 3, strokeDasharray: '6 5', opacity: 0.9 },
    });
  }

  return { nodes, edges, rowCount: rows.length };
}

// ── Component ────────────────────────────────────────────────────────────────

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(
    () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  );
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

export function JourneyFlow({ phases, mode = 'progress', onStepClick }: JourneyFlowProps) {
  const reduced = usePrefersReducedMotion();
  // Follow the app's own theme (next-themes, class-based) — not the OS — so the
  // canvas can never render dark while the app is light or vice-versa.
  const { resolvedTheme } = useTheme();
  const colorMode = resolvedTheme === 'dark' ? 'dark' : 'light';

  // Keep the click handler out of the memo deps: JourneyPage passes a fresh arrow
  // each render, and we don't want to rebuild every node when the sheet opens.
  const onStepClickRef = useRef(onStepClick);
  onStepClickRef.current = onStepClick;
  const stableClick = useCallback<NonNullable<JourneyFlowProps['onStepClick']>>(
    (step, ctx) => onStepClickRef.current?.(step, ctx),
    [],
  );

  const visible = useMemo(
    () => (mode === 'structure' ? phases : phases.filter((p) => !p.is_external)),
    [phases, mode],
  );
  const current = useMemo(() => (mode === 'progress' ? findCurrentStep(phases) : null), [phases, mode]);

  const { nodes: builtNodes, edges: builtEdges, rowCount } = useMemo(
    () => buildFlow(phases, current, reduced, mode, stableClick),
    [phases, current, reduced, mode, stableClick],
  );

  const [nodes, setNodes, onNodesChange] = useNodesState(builtNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(builtEdges);
  useEffect(() => setNodes(builtNodes), [builtNodes, setNodes]);
  useEffect(() => setEdges(builtEdges), [builtEdges, setEdges]);

  if (visible.length === 0) {
    return <p className="py-12 text-center text-sm text-muted-foreground">لا توجد مراحل في هذه الرحلة.</p>;
  }

  // Size the canvas to the content so fitView renders the nodes near full size
  // (a fixed viewport-height box would shrink a tall path to fit). The page scrolls
  // this tall panel; the canvas itself never pans.
  const flowHeight = Math.max(520, (rowCount - 1) * ROW_H + 240);

  return (
    // dir=ltr overrides the page's RTL wrapper so React Flow's layout maths hold;
    // the RTL reading is baked into the node coordinates and each node's own dir.
    <TooltipProvider delayDuration={150}>
      <div
        dir="ltr"
        className="w-full overflow-hidden rounded-2xl border bg-gradient-to-b from-muted/30 to-background"
        style={{ height: flowHeight }}
      >
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          nodeTypes={nodeTypes}
          fitView
          fitViewOptions={{ padding: 0.1 }}
          // Static canvas: no dragging to move, no zoom in/out — fit once and hold.
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable
          minZoom={0.15}
          maxZoom={1.5}
          panOnDrag={false}
          panOnScroll={false}
          zoomOnScroll={false}
          zoomOnPinch={false}
          zoomOnDoubleClick={false}
          preventScrolling={false}
          proOptions={{ hideAttribution: true }}
          colorMode={colorMode}
        >
          <Background variant={BackgroundVariant.Dots} gap={24} />
        </ReactFlow>
      </div>
    </TooltipProvider>
  );
}
