import { useCallback, useEffect, useState } from 'react';
import { MessagesSquare } from 'lucide-react';
import { StudentLayout } from '@/components/student/StudentLayout';
import { Skeleton } from '@/components/ui/skeleton';
import { ChatThread } from '@/components/chat/ChatThread';
import { SoundMuteToggle } from '@/components/shared/SoundMuteToggle';
import { studentApi } from '@/services/studentApiService';
import type { ChatContact, ChatMessage } from '@/types/chat';

export default function StudentMessagesPage() {
  const [teacher, setTeacher] = useState<ChatContact | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    studentApi.chat.conversation()
      .then((res) => {
        setTeacher((res.data as unknown as { teacher: ChatContact | null })?.teacher ?? null);
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  const load = useCallback(async (afterId?: number) => {
    const res = await studentApi.chat.messages(afterId ? { after_id: afterId } : undefined);
    return ((res.data as unknown as { messages?: ChatMessage[] })?.messages) ?? [];
  }, []);

  const send = useCallback(async (formData: FormData) => {
    const res = await studentApi.chat.send(formData);
    return res.data as unknown as ChatMessage;
  }, []);

  const markRead = useCallback(async () => {
    await studentApi.chat.markRead();
  }, []);

  const shell = 'rounded-xl border border-border bg-card overflow-hidden shadow-sm h-[calc(100dvh-15rem)] min-h-[26rem] max-h-[46rem]';

  return (
    <StudentLayout title="المحادثات">
      <div className="flex items-center justify-end -mt-2 mb-3">
        <SoundMuteToggle withLabel />
      </div>

      {loading ? (
        <div className={shell}>
          <div className="p-4 space-y-3">
            <Skeleton className="h-10 w-1/3 rounded-2xl" />
            <Skeleton className="h-12 w-2/3 rounded-2xl" />
            <Skeleton className="h-10 w-1/2 rounded-2xl mr-auto" />
          </div>
        </div>
      ) : !teacher ? (
        <div className={`${shell} grid place-items-center text-center px-6`}>
          <div className="space-y-2 max-w-xs">
            <span className="mx-auto h-14 w-14 rounded-full bg-muted grid place-items-center">
              <MessagesSquare className="h-6 w-6 text-muted-foreground" />
            </span>
            <p className="text-sm font-medium">لم يتم تعيين ميسر بعد</p>
            <p className="text-xs text-muted-foreground">
              فور تعيين ميسرك ستفتح المحادثة هنا وتستطيع مراسلته مباشرة.
            </p>
          </div>
        </div>
      ) : (
        <div className={shell}>
          <ChatThread
            title={teacher.name}
            subtitle="ميسرك"
            load={load}
            send={send}
            markRead={markRead}
          />
        </div>
      )}
    </StudentLayout>
  );
}
