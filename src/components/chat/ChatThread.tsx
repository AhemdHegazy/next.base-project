import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronRight, MessagesSquare, RotateCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { requestChatUnreadRefresh } from '@/lib/chat-events';
import { cn } from '@/lib/utils';
import type { ChatMessage } from '@/types/chat';
import { MessageBubble } from './MessageBubble';
import { MessageComposer } from './MessageComposer';
import { dayLabel, initials, isNewDay } from './chat-format';

/** Same cadence as the header badge. */
const POLL_MS = 10_000;

interface ChatThreadProps {
  title: string;
  subtitle?: string;
  /** Newest page when called bare; only rows after `afterId` when polling. */
  load: (afterId?: number) => Promise<ChatMessage[]>;
  send: (formData: FormData) => Promise<ChatMessage>;
  markRead: () => Promise<void>;
  /** Mobile "back to the roster" affordance; omitted on single-thread screens. */
  onBack?: () => void;
  /** Fires after a send lands, so a roster can re-sort. */
  onSent?: () => void;
  className?: string;
}

/**
 * The thread engine behind both chat pages. Remount it (via `key`) to switch
 * conversations — that resets history, polling, and scroll in one step.
 */
export function ChatThread({
  title, subtitle, load, send, markRead, onBack, onSent, className,
}: ChatThreadProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const nearBottomRef = useRef(true);
  const messagesRef = useRef<ChatMessage[]>([]);
  useEffect(() => { messagesRef.current = messages; }, [messages]);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'auto') => {
    const el = scrollRef.current;
    if (!el) return;
    requestAnimationFrame(() => el.scrollTo({ top: el.scrollHeight, behavior }));
  }, []);

  const acknowledge = useCallback(async () => {
    try {
      await markRead();
      setMessages((prev) => prev.map((m) => (m.is_mine ? m : { ...m, read: true })));
      requestChatUnreadRefresh(); // clear the header badge without waiting for its tick
    } catch (err) {
      console.error(err);
    }
  }, [markRead]);

  /** First paint: newest page, pinned to the bottom, then mark everything read. */
  const loadInitial = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const rows = await load();
      setMessages(rows);
      scrollToBottom();
      if (rows.some((m) => !m.is_mine)) void acknowledge();
    } catch (err) {
      console.error(err);
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [load, acknowledge, scrollToBottom]);

  useEffect(() => { void loadInitial(); }, [loadInitial]);

  useEffect(() => {
    const tick = async () => {
      if (document.visibilityState !== 'visible') return;

      const current = messagesRef.current;
      const settled = current.filter((m) => !m.pending);
      // A ✓ only becomes ✓✓ on an OLD row, which `after_id` can never return —
      // so while any of my messages is still unread, refetch the page instead.
      const awaitingReceipt = settled.some((m) => m.is_mine && !m.read);
      const lastId = settled.length ? settled[settled.length - 1].id : 0;

      try {
        const rows = await load(awaitingReceipt ? undefined : (lastId || undefined));
        if (!rows.length) return;

        const known = new Set(current.map((m) => m.id));
        const incoming = rows.some((m) => !m.is_mine && !known.has(m.id));

        setMessages((prev) => {
          const pending = prev.filter((m) => m.pending);
          const merged = awaitingReceipt ? rows : [...prev.filter((m) => !m.pending), ...rows];

          const seen = new Set<number>();
          const deduped = merged.filter((m) => {
            if (seen.has(m.id)) return false;
            seen.add(m.id);
            return true;
          });

          return [...deduped, ...pending];
        });

        if (incoming) {
          void acknowledge();
          if (nearBottomRef.current) scrollToBottom('smooth');
        }
      } catch (err) {
        console.error(err);
      }
    };

    const id = window.setInterval(tick, POLL_MS);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [load, acknowledge, scrollToBottom]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    nearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
  };

  const handleSend = async (formData: FormData) => {
    const tempId = -Date.now();
    const type = (formData.get('type') as ChatMessage['type']) ?? 'text';
    const body = (formData.get('body') as string) ?? null;

    const optimistic: ChatMessage = {
      id: tempId,
      conversation_id: 0,
      type,
      body: type === 'text' ? body : body || null,
      attachment: null,
      duration_seconds: null,
      is_mine: true,
      read: false,
      created_at: new Date().toISOString(),
      pending: true,
    };

    // Attachment bubbles have nothing to show until the server answers, so only
    // text gets an optimistic placeholder; the rest just show the composer busy.
    if (type === 'text') {
      setMessages((prev) => [...prev, optimistic]);
      scrollToBottom('smooth');
    }

    try {
      const saved = await send(formData);
      setMessages((prev) => [...prev.filter((m) => m.id !== tempId && m.id !== saved.id), saved]);
      scrollToBottom('smooth');
      onSent?.();
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      throw err; // the composer surfaces it and keeps the draft
    }
  };

  return (
    <div className={cn('flex flex-col h-full min-h-0 bg-background', className)} dir="rtl">
      <header className="flex items-center gap-3 px-3 sm:px-4 h-14 border-b border-border bg-card shrink-0">
        {onBack && (
          <Button variant="ghost" size="icon" onClick={onBack} aria-label="رجوع" className="h-9 w-9 -mr-1 lg:hidden">
            <ChevronRight className="h-5 w-5" />
          </Button>
        )}
        <span className="h-9 w-9 shrink-0 rounded-full bg-primary/10 text-primary grid place-items-center text-xs font-bold">
          {initials(title)}
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold truncate">{title}</p>
          {subtitle && <p className="text-[11px] text-muted-foreground truncate">{subtitle}</p>}
        </div>
      </header>

      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="chat-canvas flex-1 min-h-0 overflow-y-auto px-3 sm:px-4 py-4 space-y-2"
      >
        {loading ? (
          <div className="space-y-3">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className={cn('flex', i % 2 ? 'justify-end' : 'justify-start')}>
                <Skeleton className={cn('h-12 rounded-2xl', i % 2 ? 'w-1/2' : 'w-2/3')} />
              </div>
            ))}
          </div>
        ) : failed ? (
          <div className="h-full grid place-items-center text-center px-6">
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">تعذّر تحميل المحادثة.</p>
              <Button variant="outline" size="sm" onClick={loadInitial} className="gap-2">
                <RotateCw className="h-3.5 w-3.5" />
                إعادة المحاولة
              </Button>
            </div>
          </div>
        ) : messages.length === 0 ? (
          <div className="h-full grid place-items-center text-center px-6">
            <div className="space-y-2">
              <span className="mx-auto h-12 w-12 rounded-full bg-card border border-border grid place-items-center">
                <MessagesSquare className="h-5 w-5 text-muted-foreground" />
              </span>
              <p className="text-sm font-medium">ابدأ المحادثة</p>
              <p className="text-xs text-muted-foreground">اكتب أول رسالة في الأسفل.</p>
            </div>
          </div>
        ) : (
          messages.map((message, index) => (
            <div key={message.id} className="space-y-2">
              {isNewDay(message.created_at, messages[index - 1]?.created_at) && (
                <div className="flex justify-center py-1">
                  <span className="rounded-full border border-border bg-background/80 backdrop-blur-sm px-3 py-1 text-[11px] font-medium text-muted-foreground">
                    {dayLabel(message.created_at)}
                  </span>
                </div>
              )}
              <MessageBubble message={message} />
            </div>
          ))
        )}
      </div>

      <MessageComposer onSend={handleSend} disabled={failed} />
    </div>
  );
}
