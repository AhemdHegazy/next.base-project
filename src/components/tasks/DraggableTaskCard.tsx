/**
 * A task card wrapped for @hello-pangea/dnd, shared by every Kanban-style
 * board (status board + by-employee board) so the drag feel is identical
 * everywhere:
 *
 *  - While dragging, the card is portaled to <body> so it escapes the
 *    column's `overflow-hidden` and any transformed ancestor (the mobile
 *    drawer layouts use `transform`), which would otherwise offset or clip a
 *    `position: fixed` child — that's what keeps it glued to the cursor like
 *    Trello/Jira.
 *  - It lifts: deep shadow, primary ring, `cursor-grabbing`, and a ~3° tilt
 *    appended to the library's own positioning transform (never replacing it,
 *    or cursor tracking breaks). The tilt is dropped under reduced motion.
 */
import type { CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { Draggable } from '@hello-pangea/dnd';
import { TaskCard } from './TaskCard';
import type { Task } from '@/types/task';

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

interface DraggableTaskCardProps {
  task: Task;
  /** Must be unique within the DragDropContext. */
  draggableId: string;
  index: number;
  isDragDisabled?: boolean;
  onClick?: () => void;
  /** Entry-stagger delay (ms), applied only while idle (not dragging). */
  enterDelayMs?: number;
  /** Kanban columns encode status in the header — cards stay neutral. */
  cardVariant?: 'default' | 'board';
}

export function DraggableTaskCard({
  task,
  draggableId,
  index,
  isDragDisabled,
  onClick,
  enterDelayMs,
  cardVariant = 'default',
}: DraggableTaskCardProps) {
  return (
    <Draggable draggableId={draggableId} index={index} isDragDisabled={isDragDisabled}>
      {(provided, snapshot) => {
        const isDragging = snapshot.isDragging;
        const base = provided.draggableProps.style;

        // CRITICAL: always spread the drag library's own positioning style
        // (`draggableProps.style`) first — while dragging it carries the
        // fixed-position transform that makes the card track the cursor.
        // Wiping it kills tracking; the lift tilt is *appended* to it. Idle
        // cards only layer on the optional entry-stagger delay.
        const style: CSSProperties = isDragging
          ? {
              ...base,
              transform: prefersReducedMotion()
                ? base?.transform
                : `${base?.transform ?? ''} rotate(3deg)`,
            }
          : {
              ...base,
              ...(enterDelayMs != null ? { animationDelay: `${enterDelayMs}ms` } : {}),
            };

        const node = (
          <div
            ref={provided.innerRef}
            {...provided.draggableProps}
            {...provided.dragHandleProps}
            style={style}
            className={
              isDragging
                ? 'cursor-grabbing rounded-lg shadow-2xl ring-1 ring-primary/20'
                : 'cursor-grab transition-transform animate-in fade-in-0 fill-mode-both duration-500 motion-reduce:animate-none'
            }
          >
            <TaskCard task={task} onClick={onClick} variant={cardVariant} />
          </div>
        );

        return isDragging ? createPortal(node, document.body) : node;
      }}
    </Draggable>
  );
}
