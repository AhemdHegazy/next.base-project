import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MessageCircle, MessagesSquare } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/contexts/AuthContext';
import { SoundMuteToggle } from '@/components/shared/SoundMuteToggle';
import { useChatUnread } from '@/hooks/useChatUnread';
import { unlockAudio } from '@/lib/app-sound';
import { studentApi } from '@/services/studentApiService';
import { teacherApi } from '@/services/teacherApiService';
import { cn } from '@/lib/utils';
import type { ChatContact, ChatConversationRow, ChatMessage } from '@/types/chat';
import { ConversationList } from './ConversationList';
import { rosterTime } from './chat-format';

/**
 * Header chat entry point — sibling of NotificationBell, and deliberately the
 * same badge markup so a red pill means the same thing wherever it appears.
 * Its mute is the app-wide one, shared with the bell: silencing here silences
 * notifications too.
 */
export function ChatButton() {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState<ChatConversationRow[]>([]);
  const [recent, setRecent] = useState<ChatMessage[]>([]);
  const [teacher, setTeacher] = useState<ChatContact | null>(null);

  const navigate = useNavigate();
  const { user } = useAuth();
  const { count, refresh } = useChatUnread();

  const isTeacher = user?.role === 'teacher';
  const isStudent = user?.role === 'student';
  const messagesPath = isTeacher ? '/teacher/messages' : '/messages';

  const loadPeek = useCallback(async () => {
    setLoading(true);
    try {
      if (isTeacher) {
        const res = await teacherApi.chat.conversations();
        setRows(((res.data as unknown as { data?: ChatConversationRow[] })?.data) ?? []);
      } else if (isStudent) {
        const [conv, msgs] = await Promise.all([
          studentApi.chat.conversation(),
          studentApi.chat.messages({ per_page: 6 }).catch(() => null),
        ]);
        setTeacher((conv.data as unknown as { teacher: ChatContact | null })?.teacher ?? null);
        setRecent(((msgs?.data as unknown as { messages?: ChatMessage[] })?.messages) ?? []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [isTeacher, isStudent]);

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) {
      unlockAudio(); // SoundProvider armed it already; this resumes after a bfcache restore
      void loadPeek();
      void refresh();
    }
  };

  const go = (path: string) => {
    setOpen(false);
    navigate(path);
  };

  if (!isTeacher && !isStudent) return null;

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative h-9 w-9 rounded-full" aria-label="المحادثات">
          <MessageCircle className="h-5 w-5" />
          {count > 0 && (
            <span className="absolute top-1 right-1 min-w-[18px] h-[18px] rounded-full bg-destructive text-destructive-foreground text-[10px] font-bold flex items-center justify-center px-1 leading-none">
              {count > 99 ? '99+' : count}
            </span>
          )}
        </Button>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        sideOffset={8}
        dir="rtl"
        className="w-[calc(100vw-2rem)] sm:w-[360px] max-w-[360px] p-0 overflow-hidden flex flex-col"
        style={{ maxHeight: '480px' }}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-border shrink-0">
          <h3 className="font-semibold text-sm">المحادثات</h3>
          <SoundMuteToggle />
        </div>

        <div className="overflow-y-auto flex-1 min-h-0">
          {loading ? (
            <div className="p-3 space-y-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex items-center gap-3">
                  <Skeleton className="h-10 w-10 rounded-full shrink-0" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-3.5 w-1/3" />
                    <Skeleton className="h-3 w-2/3" />
                  </div>
                </div>
              ))}
            </div>
          ) : isTeacher ? (
            <ConversationList
              compact
              rows={rows}
              onSelect={(studentId) => go(`/teacher/messages?student=${studentId}`)}
            />
          ) : !teacher ? (
            <div className="flex flex-col items-center justify-center py-12 gap-3 text-center px-6">
              <span className="w-12 h-12 rounded-full bg-muted flex items-center justify-center">
                <MessagesSquare className="h-6 w-6 text-muted-foreground" />
              </span>
              <div>
                <p className="text-sm font-medium">لم يتم تعيين ميسر بعد</p>
                <p className="text-xs text-muted-foreground mt-0.5">ستتمكن من المراسلة فور تعيين ميسرك.</p>
              </div>
            </div>
          ) : recent.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 gap-2 text-center px-6">
              <p className="text-sm font-medium">ابدأ المحادثة مع {teacher.name}</p>
              <p className="text-xs text-muted-foreground">افتح المحادثة واكتب أول رسالة.</p>
            </div>
          ) : (
            <ul className="divide-y divide-border/60">
              {recent.slice().reverse().map((m) => (
                <li key={m.id}>
                  <button
                    type="button"
                    onClick={() => go('/messages')}
                    className={cn(
                      'w-full text-right px-4 py-3 hover:bg-muted/60 transition-colors',
                      !m.is_mine && !m.read && 'bg-primary/5'
                    )}
                  >
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="text-xs font-semibold">{m.is_mine ? 'أنت' : teacher.name}</span>
                      <span className="text-[10px] tabular-nums text-muted-foreground">
                        {rosterTime(m.created_at)}
                      </span>
                    </span>
                    <span className="block text-xs text-muted-foreground truncate mt-0.5">
                      {m.type === 'image' ? '📷 صورة'
                        : m.type === 'voice' ? '🎤 رسالة صوتية'
                          : m.type === 'file' ? `📎 ${m.attachment?.name ?? 'ملف'}`
                            : m.body}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="border-t border-border px-4 py-2.5 shrink-0 bg-muted/30">
          <Button
            variant="ghost"
            size="sm"
            className="w-full h-8 text-xs text-muted-foreground hover:text-foreground"
            onClick={() => go(messagesPath)}
          >
            فتح كل المحادثات
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
