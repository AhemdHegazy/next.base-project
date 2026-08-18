import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  Position,
  useNodesState,
  useEdgesState,
  useNodesInitialized,
  useReactFlow,
  type FitViewOptions,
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
import { useCoarsePointer } from '@/hooks/use-mobile';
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
const NEUTRAL = '#94a3b8'; // slate-400 — the endpoints' own hue

/** Breathing room between the outermost node and the pane's border, in px. */
const FIT_PAD = 24;

/**
 * Node box geometry, in px — the measured box, not just the marker.
 *
 * Every node type centres its interactive marker in a `MARK_H`-tall row so all
 * the (hidden) side handles share one vertical centre and connectors run dead
 * straight. The caption then sits *in flow* beneath that row rather than
 * `absolute`, so the box React Flow measures actually contains it.
 *
 * That distinction is the whole bug: an `absolute` caption contributes nothing to
 * the node's measured size, so `fitView` fitted the markers only and the pane
 * clipped every caption that hung past the outermost marker — which is what made
 * the path look cropped on a tablet.
 */
const MARK_H = 80; // the h-20 marker row shared by all node types
const PHASE_BOX_W = 208; // w-52 — the phase caption card
const PHASE_MARK_W = 80; // the h-20 w-20 milestone circle
const STEP_BOX_W = 176; // w-44 — the activity caption card
const STEP_MARK_W = 64; // the h-16 w-16 activity circle

/** Widest measured node box — drives the content-width estimate for the pane. */
const NODE_BOX_W = PHASE_BOX_W;
/** Marker row + caption gap + a two-line caption — the tallest node box. */
const NODE_BOX_H = MARK_H + 12 + 68;

/** The flow-space width a row of `cells` occupies, caption card included. */
const rowWidth = (cells: number) => (cells - 1) * GAP_X + NODE_BOX_W;

/**
 * The widest snake that still draws at near-full size in `paneWidth`.
 *
 * A hard-coded 4 per row made the widest row ~900px, which `fitView` then had to
 * shrink to ~0.7 on the tablet in portrait — small enough that captions stopped
 * being readable, and (before the box fix) small enough to hide the clipping.
 * Dropping a cell instead trades width for height, which the page can just scroll.
 *
 * The thresholds come from the geometry above, not from the app's layout
 * breakpoints: what decides this is whether a row fits *the pane*, and the pane is
 * narrower than the window by the sidebar — 1254px of X9a landscape is only ~934px
 * of canvas. `0.9` allows a 10% downscale before giving up a cell.
 */
function cellsForWidth(paneWidth: number): number {
  const budget = (paneWidth - FIT_PAD * 2) / 0.9;
  if (rowWidth(4) <= budget) return 4;
  if (rowWidth(3) <= budget) return 3;
  return 2;
}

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

/**
 * Six hidden ports per node, pinned to the *marker row* rather than to the
 * measured box.
 *
 * `inset` is the horizontal distance from the box edge to the marker edge —
 * `(boxWidth - markerWidth) / 2` — so a side handle still lands on the circle it
 * belongs to even though the box around it is caption-wide. Without it, widening
 * the box to fix the clipping would have dragged every connector out to the
 * caption's edge and left 20px stubs between adjacent cards.
 *
 * The vertical overrides do the same job for the taller box: `top: MARK_H / 2`
 * keeps the side handles on the marker's centre line, and `top: MARK_H` keeps the
 * bottom (row-to-row) port at the marker's underside instead of the caption's.
 */
function HiddenHandles({ inset = 0 }: { inset?: number }) {
  const side = { ...HANDLE_STYLE, top: MARK_H / 2, bottom: 'auto' as const };
  return (
    <>
      <Handle type="target" position={Position.Left} id="tl" isConnectable={false} style={{ ...side, left: inset }} />
      <Handle type="target" position={Position.Right} id="tr" isConnectable={false} style={{ ...side, right: inset }} />
      <Handle type="target" position={Position.Top} id="tt" isConnectable={false} style={{ ...HANDLE_STYLE, top: 0 }} />
      <Handle type="source" position={Position.Left} id="sl" isConnectable={false} style={{ ...side, left: inset }} />
      <Handle type="source" position={Position.Right} id="sr" isConnectable={false} style={{ ...side, right: inset }} />
      <Handle type="source" position={Position.Bottom} id="sb" isConnectable={false} style={{ ...HANDLE_STYLE, top: MARK_H, bottom: 'auto' }} />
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
// The interactive marker sits centred in a fixed MARK_H-tall row so every node
// type's (hidden) side-handles share the same vertical centre — connectors then
// run dead straight between them. The caption follows *in normal flow* beneath
// that row, and the box is as wide as the caption, so the node React Flow
// measures is the node you can actually see. See HiddenHandles.

function PhaseNodeView({ data }: NodeProps) {
  const d = data as PhaseNodeData;
  return (
    <div className="relative flex w-52 flex-col items-center" dir="rtl">
      <HiddenHandles inset={(PHASE_BOX_W - PHASE_MARK_W) / 2} />
      <div className="flex h-20 w-full items-center justify-center">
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
          <p className="mt-0.5 text-xs text-muted-foreground pt-2">
            المرحلة {d.order}{d.isExternal ? ' · خارجي' : ''}{d.hours ? ` · ${d.hours}` : ''}
          </p>
          {!d.isStructure && <p className="mt-1 text-xs">{d.approved}/{d.total} نشاط معتمد</p>}
        </TooltipContent>
      </Tooltip>
      </div>
      <div className="pointer-events-none mt-3 w-full">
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
    // The station card *is* the marker (w-48), so box and marker widths already
    // agree — no inset, and no separate caption to keep inside the bounds.
    <div className="relative flex h-20 w-48 items-center justify-center" dir="rtl">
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
            {d.hours && <p className="text-xs text-muted-foreground pt-2">{d.hours}</p>}
          </div>
        </TooltipTrigger>
        <TooltipContent side="top" dir="rtl" className="max-w-xs text-right">
          <p className="text-sm font-semibold">{d.ordinal} — {d.title}</p>
          {d.hours && <p className="mt-0.5 text-xs text-muted-foreground pt-2">{d.hours}</p>}
          {d.isStructure
            ? <p className="mt-1 text-xs text-muted-foreground pt-2">{d.total} نشاط</p>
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
    <div className="relative flex w-44 flex-col items-center" dir="rtl">
      <HiddenHandles inset={(STEP_BOX_W - STEP_MARK_W) / 2} />
      <div className="flex h-20 w-full items-center justify-center">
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
          <p className="mt-0.5 text-xs text-muted-foreground pt-2">
            {typeLabel}{duration ? ` · ${duration}` : ''}
          </p>
          {step.criterion_upper_ar && (
            <p className="mt-1 text-xs leading-relaxed">{step.criterion_upper_ar}</p>
          )}
          {statusLabel && <p className="mt-1 text-[11px] font-medium text-primary">{statusLabel}</p>}
          {step.is_locked && <p className="mt-1 text-[11px] text-muted-foreground">مقفل — أكمل النشاط السابق</p>}
        </TooltipContent>
      </Tooltip>
      </div>
      <div className="pointer-events-none mt-3 w-full">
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
  cellsPerRow: number,
): { nodes: Node[]; edges: Edge[]; rowCount: number; colCount: number } {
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
  const headerEnd = firstPhaseIdx >= 0 ? firstPhaseIdx + 1 : Math.min(flat.length, cellsPerRow);
  const rows: RawNode[][] = [flat.slice(0, headerEnd)];
  for (let i = headerEnd; i < flat.length; i += cellsPerRow) {
    rows.push(flat.slice(i, i + cellsPerRow));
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

  return {
    nodes,
    edges,
    rowCount: rows.length,
    colCount: rows.reduce((max, r) => Math.max(max, r.length), 1),
  };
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

/** The pane's own width, measured — the snake's shape is derived from it. */
function useMeasuredWidth<T extends HTMLElement>(ref: RefObject<T>): number {
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? 0;
      // Quantised: a 1px scrollbar flicker must not rebuild every node.
      setWidth((prev) => (Math.abs(prev - w) > 8 ? w : prev));
    });
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, [ref]);
  return width;
}

/**
 * `fitView` runs once on init and never again — React Flow tracks the pane's new
 * size on resize but deliberately leaves the viewport alone. Since the snake
 * itself reflows (cells per row change with width), the fit has to be re-run, or
 * a rotation would leave the freshly-rebuilt path framed for the old width.
 */
function AutoFitView({ signature, options }: { signature: string; options: FitViewOptions }) {
  const { fitView } = useReactFlow();
  const initialized = useNodesInitialized();

  useEffect(() => {
    if (!initialized) return;
    void fitView(options);
    // `options` is a stable module constant; `signature` collapses the node set,
    // cell count and pane size into the one value worth re-fitting on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialized, signature, fitView]);

  return null;
}

/**
 * Padding is in *viewport* px, applied after the fit, and is here only to keep the
 * outermost nodes off the pane's own border — the caption clipping itself is fixed
 * at the source, by making each node's measured box contain its caption.
 */
const FIT_OPTIONS: FitViewOptions = { padding: `${FIT_PAD}px` };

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

  // The pane measures itself, and the snake's width follows: 2 cells per row on a
  // phone, 3 on a tablet in portrait, 4 from a laptop up.
  const paneRef = useRef<HTMLDivElement>(null);
  const paneWidth = useMeasuredWidth(paneRef);
  const cellsPerRow = cellsForWidth(paneWidth || 1024);

  const { nodes: builtNodes, edges: builtEdges, rowCount, colCount } = useMemo(
    () => buildFlow(phases, current, reduced, mode, stableClick, cellsPerRow),
    [phases, current, reduced, mode, stableClick, cellsPerRow],
  );

  const [nodes, setNodes, onNodesChange] = useNodesState(builtNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(builtEdges);
  useEffect(() => setNodes(builtNodes), [builtNodes, setNodes]);
  useEffect(() => setEdges(builtEdges), [builtEdges, setEdges]);

  // A finger, not a mouse: on a tablet or phone the canvas has to be pannable and
  // pinch-zoomable, because that is the only way to reach anything the fit could
  // not show. Desktop keeps the original fit-once-and-hold behaviour.
  const touch = useCoarsePointer();

  if (visible.length === 0) {
    return <p className="py-12 text-center text-sm text-muted-foreground">لا توجد مراحل في هذه الرحلة.</p>;
  }

  /*
   * Size the canvas to the *fitted* content, not to the raw content.
   *
   * The old `(rowCount - 1) * ROW_H + 240` ignored width entirely: `fitView`
   * preserves aspect ratio, so on a narrow pane the path was scaled down to fit
   * horizontally and then centred vertically inside a box far taller than the
   * result needed — on the X9a in landscape that left ~450px of empty dotted
   * canvas above the first node, pushing the whole path below the fold.
   *
   * Estimating the same scale here instead makes the panel exactly as tall as the
   * path will actually draw. Capped at 1 so the nodes are never blown up past
   * their design size on a wide screen; the page scrolls whatever is left.
   */
  const contentW = rowWidth(colCount);
  const contentH = (rowCount - 1) * ROW_H + NODE_BOX_H;
  const fitScale = paneWidth > 0 ? Math.min(1, (paneWidth - FIT_PAD * 2) / contentW) : 1;
  const flowHeight = Math.max(420, Math.round(contentH * fitScale) + FIT_PAD * 2);

  return (
    // dir=ltr overrides the page's RTL wrapper so React Flow's layout maths hold;
    // the RTL reading is baked into the node coordinates and each node's own dir.
    <TooltipProvider delayDuration={150}>
      <div
        ref={paneRef}
        dir="ltr"
        className="w-full overflow-hidden rounded-2xl border bg-gradient-to-b from-muted/30 to-background"
        style={{ height: flowHeight }}
      >
        <ReactFlowProvider>
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            nodeTypes={nodeTypes}
            fitView
            fitViewOptions={FIT_OPTIONS}
            nodesDraggable={false}
            nodesConnectable={false}
            elementsSelectable
            // Kept permissive: `fitView` is itself clamped by minZoom, so raising
            // this floor could reintroduce a clipped fit on an unusually long journey.
            minZoom={0.15}
            maxZoom={1.5}
            // On touch the canvas is explorable — drag to pan, pinch to zoom — so
            // nothing the fit could not frame is unreachable. `panOnScroll` and
            // `zoomOnScroll` stay off in both modes so a two-finger scroll still
            // scrolls the *page*, which is how the student moves down the path.
            panOnDrag={touch}
            zoomOnPinch={touch}
            panOnScroll={false}
            zoomOnScroll={false}
            zoomOnDoubleClick={false}
            preventScrolling={false}
            proOptions={{ hideAttribution: true }}
            colorMode={colorMode}
          >
            <Background variant={BackgroundVariant.Dots} gap={24} />
            {/* Zoom/fit buttons, but only where panning is on: on desktop the view
                is fixed, so controls would promise something that does nothing. */}
            {touch && <Controls showInteractive={false} position="bottom-left" />}
          </ReactFlow>
          <AutoFitView
            signature={`${builtNodes.length}:${cellsPerRow}:${Math.round(paneWidth)}:${flowHeight}`}
            options={FIT_OPTIONS}
          />
        </ReactFlowProvider>
      </div>
    </TooltipProvider>
  );
}
