import { useState, useRef, useEffect } from 'react';
import { Trash2, Send } from 'lucide-react';
import { toast } from 'sonner';
import { format, parseISO } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import { useAddTaskComment, useDeleteTaskComment, useTaskComments } from '@/hooks/useTasks';
import { useAuth } from '@/contexts/AuthContext';
import { encodeCommentMentions, mentionDisplayToken } from '@/utils/taskCommentMentions';

/**
 * Someone who can be @mentioned. `user_id` is what gets written into the
 * comment token — mentions notify USERS, so the id has to be a user id.
 */
export interface MentionUser {
  user_id: string;
  employee_id?: string | null;
  name: string;
  label?: string; // e.g. 'Reporter', 'Responsible'
}

interface TaskCommentsProps {
  taskId: string;
  mentionableUsers?: MentionUser[];
  /** Comment to scroll to and briefly highlight, from a notification link. */
  highlightCommentId?: string | null;
}

/**
 * Renders comment text with mentions highlighted.
 *
 * Accepts BOTH token shapes: the stored `@[Name](user-uuid)` and the
 * legacy `@[Name]`. Only the name is shown — the uuid never surfaces.
 */
const MENTION_TOKEN = /(@\[[^\]]+\](?:\([0-9a-fA-F-]{36}\))?)/g;

function CommentText({ text }: { text: string }) {
  const parts = text.split(MENTION_TOKEN);
  return (
    <>
      {parts.map((part, i) => {
        const match = part.match(/^@\[([^\]]+)\](?:\([0-9a-fA-F-]{36}\))?$/);
        if (match) {
          return (
            <span key={i} className="text-primary font-semibold">
              @{match[1]}
            </span>
          );
        }
        return <span key={i}>{part}</span>;
      })}
    </>
  );
}

export function TaskComments({ taskId, mentionableUsers = [], highlightCommentId }: TaskCommentsProps) {
  const { user } = useAuth();
  const [comment, setComment] = useState('');
  const [page, setPage] = useState(1);

  // Mention dropdown state
  const [mentionStart, setMentionStart] = useState(-1);
  const [mentionQuery, setMentionQuery] = useState('');
  const [mentionHighlight, setMentionHighlight] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  /** Picker choices, keyed by display name, so encode uses the person you picked. */
  const pickedMentionIds = useRef<Record<string, string>>({});

  const { data, isLoading } = useTaskComments(taskId, page);

  // Comment/mention notifications link to one specific comment. Scroll it
  // into view once it has rendered and flash a ring so it is findable in a
  // long thread.
  const highlightRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!highlightCommentId || !highlightRef.current) return;
    highlightRef.current.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [highlightCommentId, data]);
  const addMutation    = useAddTaskComment();
  const deleteMutation = useDeleteTaskComment();

  const filteredMentions = mentionableUsers.filter((u) =>
    u.name.toLowerCase().includes(mentionQuery.toLowerCase()),
  );
  const showMentions = mentionStart >= 0 && filteredMentions.length > 0;

  function handleCommentChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    const val = e.target.value;
    const cursor = e.target.selectionStart ?? val.length;
    setComment(val);

    // Detect @query before the cursor. A trailing space means the mention
    // was just committed (`@Name `), so close the picker instead of treating
    // the name as a new search.
    const textBeforeCursor = val.slice(0, cursor);
    const atMatch = textBeforeCursor.match(/@([^@\n]*)$/);

    if (atMatch && !atMatch[1].endsWith(' ')) {
      setMentionStart(cursor - atMatch[0].length);
      setMentionQuery(atMatch[1]);
      setMentionHighlight(0);
    } else {
      setMentionStart(-1);
      setMentionQuery('');
    }
  }

  function insertMention(u: MentionUser) {
    const cursor = textareaRef.current?.selectionStart ?? comment.length;
    const before = comment.slice(0, mentionStart);
    const after = comment.slice(cursor);
    // Composer shows `@Name` only. The uuid is attached on submit.
    pickedMentionIds.current[u.name] = u.user_id;
    const inserted = mentionDisplayToken(u.name);
    const newText = `${before}${inserted}${after}`;
    setComment(newText);
    setMentionStart(-1);
    setMentionQuery('');
    setTimeout(() => {
      if (textareaRef.current) {
        const pos = mentionStart + inserted.length;
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(pos, pos);
      }
    }, 0);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (!showMentions) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setMentionHighlight((h) => Math.min(h + 1, filteredMentions.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setMentionHighlight((h) => Math.max(h - 1, 0));
    } else if (e.key === 'Enter' || e.key === 'Tab') {
      if (filteredMentions[mentionHighlight]) {
        e.preventDefault();
        insertMention(filteredMentions[mentionHighlight]);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setMentionStart(-1);
      setMentionQuery('');
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!comment.trim()) return;
    try {
      const body = encodeCommentMentions(
        comment.trim(),
        mentionableUsers,
        pickedMentionIds.current,
      );
      await addMutation.mutateAsync({ taskId, comment: body });
      setComment('');
      pickedMentionIds.current = {};
      setMentionStart(-1);
      setMentionQuery('');
      toast.success('Comment added');
    } catch {
      toast.error('Failed to add comment');
    }
  }

  async function handleDelete(commentId: string) {
    try {
      await deleteMutation.mutateAsync({ taskId, commentId });
      toast.success('Comment deleted');
    } catch {
      toast.error('Failed to delete comment');
    }
  }

  return (
    <div className="space-y-4">
      {isLoading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => <Skeleton key={i} className="h-16 w-full" />)}
        </div>
      ) : data?.data.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-6">No comments yet.</p>
      ) : (
        <div className="space-y-3">
          {data?.data.map((c) => (
            <div
              key={c.id}
              ref={c.id === highlightCommentId ? highlightRef : undefined}
              className={
                'rounded-md border p-3 text-sm space-y-1 bg-muted/30 ' +
                (c.id === highlightCommentId ? 'ring-2 ring-primary ring-offset-1' : '')
              }
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-xs">{c.user?.name ?? 'Unknown'}</span>
                <div className="flex items-center gap-2 text-muted-foreground">
                  <span className="text-xs">{format(parseISO(c.created_at), 'MMM d, HH:mm')}</span>
                  {(user?.id === c.user_id || user?.role === 'admin') && (
                    <button
                      type="button"
                      onClick={() => handleDelete(c.id)}
                      className="hover:text-destructive transition-colors"
                      disabled={deleteMutation.isPending}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
              <p className="whitespace-pre-wrap text-sm">
                <CommentText text={c.comment} />
              </p>
            </div>
          ))}
          {data && data.meta.last_page > page && (
            <Button variant="outline" size="sm" onClick={() => setPage((p) => p + 1)} className="w-full">
              Load more
            </Button>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} className="relative flex gap-2">
        <div className="relative flex-1">
          <Textarea
            ref={textareaRef}
            placeholder={mentionableUsers.length > 0 ? 'Write a comment… type @ to mention someone' : 'Write a comment…'}
            value={comment}
            onChange={handleCommentChange}
            onKeyDown={handleKeyDown}
            className="min-h-[72px] resize-none text-sm"
          />

          {/* @mention dropdown */}
          {showMentions && (
            <div className="absolute bottom-full mb-1 left-0 z-50 w-64 rounded-md border bg-popover shadow-md overflow-hidden">
              {filteredMentions.map((u, i) => (
                <button
                  key={u.user_id}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault(); // keep textarea focused
                    insertMention(u);
                  }}
                  className={
                    'flex w-full items-center justify-between px-3 py-2 text-sm text-left transition-colors ' +
                    (i === mentionHighlight
                      ? 'bg-accent text-accent-foreground'
                      : 'hover:bg-accent hover:text-accent-foreground')
                  }
                >
                  <span className="font-medium">{u.name}</span>
                  {u.label && (
                    <span className="text-xs text-muted-foreground capitalize">{u.label}</span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        <Button
          type="submit"
          size="icon"
          disabled={!comment.trim() || addMutation.isPending}
          className="self-end h-9 w-9"
        >
          <Send className="h-4 w-4" />
        </Button>
      </form>
    </div>
  );
}
