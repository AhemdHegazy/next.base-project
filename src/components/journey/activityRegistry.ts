/**
 * Activity registry — the single map from `activity.type` to the component that
 * renders it. `ActivityRenderer` reads only from here, so the presentation layer
 * knows types, never journey structure. Any unknown type resolves to `null` and
 * the renderer shows `Unsupported` (never a white screen).
 *
 * Migration is staged: types are moved onto the unified `ActivityComponentProps`
 * contract one at a time. `knowledge_map` is the reference. Until a type is
 * listed here, `StepViewPage` keeps rendering it through the legacy switch.
 */
import { createElement, type ComponentType } from 'react';
import type { StepSubmissionSummary } from '@/types/journey';
import type { ActivityVisualLayout } from '@/types/activityVisualLayout';
import KnowledgeMapStep from './steps/KnowledgeMapStep';
import type { KnowledgeMapContent } from './steps/KnowledgeMapContentView';
import AttendanceStep from './steps/AttendanceStep';
import PassportStep from './steps/PassportStep';
import ProgressReportStep from './steps/ProgressReportStep';
import NominationsStep from './steps/NominationsStep';
import FinalReportStep from './steps/FinalReportStep';
import ReflectionStep from './steps/ReflectionStep';
import ReflectionSpaceStep from './steps/ReflectionSpaceStep';
import { emptyReflectionValue, type ReflectionValue } from './steps/reflectionTypes';

export type StepStatus = NonNullable<StepSubmissionSummary['status']>;
export type SaveMode = 'draft' | 'submit';

/** The unified activity contract from the server (config normalised, lock resolved). */
export interface ActivityResource {
  id: number;
  type: string;
  title: string;
  order: number;
  grade: { lower: number | null; upper: number | null };
  config: Record<string, unknown>;
  locked: boolean;
  visual_layout?: ActivityVisualLayout | null;
}

/**
 * The one prop shape every migrated step component receives. Components read
 * `config` (never null — shape guaranteed per type) and `value` (the student's
 * current, always well-shaped answer), and persist via `onSave`. They know
 * nothing about endpoints, locking, or the journey around them.
 */
export interface ActivityComponentProps<V = Record<string, unknown>> {
  config: Record<string, unknown>;
  value: V;
  status: StepStatus;
  readOnly: boolean;
  /** draft = silent debounced autosave; submit = send for facilitator review. */
  onSave: (value: V, opts: { mode: SaveMode }) => Promise<void>;
}

export interface ActivityDefinition<V = unknown> {
  component: ComponentType<ActivityComponentProps<V>>;
  /** A stable empty answer so components never have to null-check `value`. */
  emptyValue: (config: Record<string, unknown>) => V;
}

const emptyKnowledgeMap = (): KnowledgeMapContent => ({
  expectations: '',
  skill_id: null,
  definition_and_goal: '',
  related_value_id: null,
  governing_principles: '',
  mature_behaviors: '',
  applied_contexts: [],
  improvement_after_applying: '',
});

/**
 * The answer shape of an activity the student cannot answer.
 *
 * The six Wave A types are read-only documents and reports: `StepController`
 * rejects both `save` and `submit` for every one of them, so their submission
 * never carries a `content_json`. `{}` is the honest empty answer — a fresh
 * object each call, so no two activities can ever share (or mutate) one.
 */
export type DisplayOnlyValue = Record<string, never>;

const emptyDisplayOnly = (): DisplayOnlyValue => ({});

function ReflectionActivityStep(props: ActivityComponentProps<ReflectionValue>) {
  return props.config.subtype === 'space'
    ? createElement(ReflectionSpaceStep, props)
    : createElement(ReflectionStep, props);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const activityRegistry: Record<string, ActivityDefinition<any>> = {
  knowledge_map: {
    component: KnowledgeMapStep,
    emptyValue: emptyKnowledgeMap,
  },

  // ── Wave A (T11): display-only. None of these calls `onSave`. ──────────────
  attendance: {
    component: AttendanceStep,
    emptyValue: emptyDisplayOnly,
  },
  attendance_workshop: {
    component: AttendanceStep,
    emptyValue: emptyDisplayOnly,
  },
  // One component, two documents. Which one it is arrives in
  // `config.document_kind` from ActivityConfig — the component is never told its
  // own activity type, and never infers it from the route.
  passport: {
    component: PassportStep,
    emptyValue: emptyDisplayOnly,
  },
  badge: {
    component: PassportStep,
    emptyValue: emptyDisplayOnly,
  },
  progress_report: {
    component: ProgressReportStep,
    emptyValue: emptyDisplayOnly,
  },
  nominations_view: {
    component: NominationsStep,
    emptyValue: emptyDisplayOnly,
  },
  final_report: {
    component: FinalReportStep,
    emptyValue: emptyDisplayOnly,
  },

  // ── Wave B (T12): editable reflection activities, all preserving `{ text }`. ──
  reflection: {
    component: ReflectionActivityStep,
    emptyValue: emptyReflectionValue,
  },
  reflection_ambassador: {
    component: ReflectionStep,
    emptyValue: emptyReflectionValue,
  },
  reflection_space: {
    component: ReflectionSpaceStep,
    emptyValue: emptyReflectionValue,
  },
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function resolveActivity(type: string): ActivityDefinition<any> | null {
  return activityRegistry[type] ?? null;
}

/**
 * Whether `StepViewPage` should route this type through `ActivityRenderer`.
 *
 * Being in the registry *is* being migrated, so this reads the registry rather
 * than a hand-kept list beside it — the previous `MIGRATED_ACTIVITY_TYPES` set
 * was a second place to forget.
 *
 * T18 deletes this function together with the legacy `StepComponent` switch:
 * once every type is registered the branch has one arm, and `StepViewPage` can
 * render `ActivityRenderer` unconditionally.
 */
export function isMigratedActivityType(type: string): boolean {
  return resolveActivity(type) !== null;
}
