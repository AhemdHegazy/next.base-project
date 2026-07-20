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
import type { ComponentType } from 'react';
import type { StepSubmissionSummary } from '@/types/journey';
import KnowledgeMapStep from './steps/KnowledgeMapStep';
import type { KnowledgeMapContent } from './steps/KnowledgeMapContentView';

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

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const activityRegistry: Record<string, ActivityDefinition<any>> = {
  knowledge_map: {
    component: KnowledgeMapStep,
    emptyValue: emptyKnowledgeMap,
  },
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function resolveActivity(type: string): ActivityDefinition<any> | null {
  return activityRegistry[type] ?? null;
}
