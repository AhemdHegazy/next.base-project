import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MessagesSquare } from 'lucide-react';
import { TeacherLayout } from '@/components/teacher/TeacherLayout';
import { ChatThread } from '@/components/chat/ChatThread';
import { ConversationList } from '@/components/chat/ConversationList';
import { SoundMuteToggle } from '@/components/shared/SoundMuteToggle';
import { teacherApi } from '@/services/teacherApiService';
import { cn } from '@/lib/utils';
import type { ChatConversationRow, ChatMessage } from '@/types/chat';

/** Same cadence as the thread, so the roster's pills track the bubbles. */
const POLL_MS = 10_000;

export default function TeacherMessagesPage() {
  const [rows, setRows] = useState<ChatConversationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchParams, setSearchParams] = useSearchParams();

  const selectedId = Number(searchParams.get('student')) || null;
  const selected = useMemo(
    () => rows.find((r) => r.student.id === selectedId) ?? null,
    [rows, selectedId],
  );

  const loadRows = useCallback(async () => {
    try {
      const res = await teacherApi.chat.conversations();
      setRows(((res.data as unknown as { data?: ChatConversationRow[] })?.data) ?? []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadRows(); }, [loadRows]);

  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') void loadRows();
    }, POLL_MS);
    return () => window.clearInterval(id);
  }, [loadRows]);

  const select = (studentId: number | null) => {
    setSearchParams(studentId ? { student: String(studentId) } : {}, { replace: true });
  };

  const load = useCallback(async (afterId?: number) => {
    if (!selectedId) return [];
    const res = await teacherApi.chat.messages(selectedId, afterId ? { after_id: afterId } : undefined);
    return ((res.data as unknown as { messages?: ChatMessage[] })?.messages) ?? [];
  }, [selectedId]);

  const send = useCallback(async (formData: FormData) => {
    if (!selectedId) throw new Error('no conversation selected');
    const res = await teacherApi.chat.send(selectedId, formData);
    return res.data as unknown as ChatMessage;
  }, [selectedId]);

  const markRead = useCallback(async () => {
    if (!selectedId) return;
    await teacherApi.chat.markRead(selectedId);
    // Clear this row's pill immediately rather than waiting for the next tick.
    setRows((prev) => prev.map((r) => (r.student.id === selectedId ? { ...r, unread_count: 0 } : r)));
  }, [selectedId]);

  return (
    <TeacherLayout title="المحادثات">
      <div className="flex items-center justify-end -mt-2 mb-3">
        <SoundMuteToggle withLabel />
      </div>

      <div
        dir="rtl"
        className="grid lg:grid-cols-[320px_1fr] rounded-xl border border-border bg-card overflow-hidden shadow-sm h-[calc(100dvh-15rem)] min-h-[26rem] max-h-[46rem]"
      >
        {/* Roster — full width on a phone until a student is picked. */}
        <div className={cn(
          'min-h-0 border-border lg:border-l lg:flex',
          selectedId ? 'hidden lg:flex' : 'flex',
        )}>
          <ConversationList
            rows={rows}
            loading={loading}
            selectedId={selectedId}
            onSelect={select}
          />
        </div>

        {/* Thread */}
        <div className={cn('min-h-0', selectedId ? 'flex flex-col' : 'hidden lg:flex lg:flex-col')}>
          {selectedId && selected ? (
            <ChatThread
              key={selectedId}
              title={selected.student.name}
              subtitle="طالب"
              load={load}
              send={send}
              markRead={markRead}
              onBack={() => select(null)}
              onSent={loadRows}
            />
          ) : (
            <div className="chat-canvas h-full grid place-items-center text-center px-6">
              <div className="space-y-2">
                <span className="mx-auto h-14 w-14 rounded-full bg-card border border-border grid place-items-center">
                  <MessagesSquare className="h-6 w-6 text-muted-foreground" />
                </span>
                <p className="text-sm font-medium">اختر طالبًا لبدء المحادثة</p>
                <p className="text-xs text-muted-foreground">كل طالب لديه محادثة خاصة معك.</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </TeacherLayout>
  );
}
