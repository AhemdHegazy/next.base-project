import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { useTheme } from 'next-themes';
import { Image as ImageIcon, Mic, Paperclip, Send, Smile, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Textarea } from '@/components/ui/textarea';
import { LaravelApiError } from '@/integrations/laravel/client';
import { useVoiceRecorder } from '@/hooks/useVoiceRecorder';
import { unlockAudio } from '@/lib/app-sound';
import { cn } from '@/lib/utils';
import { formatDuration, formatFileSize } from './chat-format';
// Type-only, so it is erased at build time and never pulls the module in eagerly.
import type { EmojiClickData, Theme } from 'emoji-picker-react';

/** ~300 kB of emoji data — kept in its own chunk until someone opens the picker. */
const EmojiPicker = lazy(() => import('emoji-picker-react'));

/** Mirrors SendMessageRequest: 8 MB for images, 25 MB for everything else. */
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_FILE_BYTES = 25 * 1024 * 1024;

interface MessageComposerProps {
  onSend: (formData: FormData) => Promise<void>;
  disabled?: boolean;
  placeholder?: string;
}

export function MessageComposer({ onSend, disabled, placeholder = 'اكتب رسالة…' }: MessageComposerProps) {
  const [body, setBody] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [sending, setSending] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  const recorder = useVoiceRecorder();
  const { resolvedTheme } = useTheme();

  // Grow with the text, up to about six lines.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 148)}px`;
  }, [body]);

  // An object URL per chosen image, revoked as soon as it is replaced.
  useEffect(() => {
    if (!file || !file.type.startsWith('image/')) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const pickFile = (chosen: File | null | undefined) => {
    if (!chosen) return;
    const isImage = chosen.type.startsWith('image/');
    const limit = isImage ? MAX_IMAGE_BYTES : MAX_FILE_BYTES;

    if (chosen.size > limit) {
      toast.error(`حجم الملف يتجاوز الحد المسموح به (${formatFileSize(limit)})`);
      return;
    }
    setFile(chosen);
  };

  const insertEmoji = (emoji: string) => {
    const el = textareaRef.current;
    if (!el) {
      setBody((prev) => prev + emoji);
      return;
    }
    const start = el.selectionStart ?? body.length;
    const end = el.selectionEnd ?? body.length;
    const next = body.slice(0, start) + emoji + body.slice(end);
    setBody(next);

    requestAnimationFrame(() => {
      el.focus();
      const caret = start + emoji.length;
      el.setSelectionRange(caret, caret);
    });
  };

  const submit = async (payload: { blob: Blob; name: string; type: 'voice'; seconds: number } | null) => {
    const text = body.trim();
    if (!payload && !text && !file) return;

    const formData = new FormData();

    if (payload) {
      formData.append('type', 'voice');
      formData.append('attachment', payload.blob, payload.name);
      formData.append('duration_seconds', String(payload.seconds));
    } else if (file) {
      formData.append('type', file.type.startsWith('image/') ? 'image' : 'file');
      formData.append('attachment', file);
      if (text) formData.append('body', text);
    } else {
      formData.append('type', 'text');
      formData.append('body', text);
    }

    setSending(true);
    try {
      await onSend(formData);
      // Only clear once the server has it — a failed send keeps the draft.
      if (!payload) {
        setBody('');
        setFile(null);
      }
    } catch (err) {
      console.error(err);
      toast.error(err instanceof LaravelApiError ? err.message : 'تعذّر إرسال الرسالة');
    } finally {
      setSending(false);
    }
  };

  const startRecording = async () => {
    unlockAudio(); // this tap is the gesture that lets later chirps play
    await recorder.start();
  };

  const finishRecording = async () => {
    const take = await recorder.stop();
    if (!take) return;
    const extension = take.mime.includes('mp4') ? 'm4a' : take.mime.includes('ogg') ? 'ogg' : 'webm';
    await submit({ blob: take.blob, name: `voice-note.${extension}`, type: 'voice', seconds: take.seconds });
  };

  const busy = disabled || sending;
  const canSend = Boolean(body.trim() || file);

  if (recorder.recording) {
    return (
      <div dir="rtl" className="flex items-center gap-3 px-3 py-3 border-t border-border bg-card">
        <span className="relative flex h-3 w-3 shrink-0">
          <span className="absolute inline-flex h-full w-full rounded-full bg-destructive/60 motion-safe:animate-ping" />
          <span className="relative inline-flex h-3 w-3 rounded-full bg-destructive" />
        </span>

        <span className="text-sm font-medium tabular-nums">{formatDuration(recorder.seconds)}</span>
        <span className="text-sm text-muted-foreground flex-1">جارٍ التسجيل…</span>

        <Button variant="ghost" size="icon" onClick={recorder.cancel} aria-label="إلغاء التسجيل"
          className="h-9 w-9 rounded-full text-muted-foreground hover:text-destructive">
          <Trash2 className="h-4 w-4" />
        </Button>
        <Button size="icon" onClick={finishRecording} aria-label="إرسال التسجيل" className="h-9 w-9 rounded-full">
          <Send className="h-4 w-4" />
        </Button>
      </div>
    );
  }

  return (
    <div dir="rtl" className="border-t border-border bg-card">
      {file && (
        <div className="flex items-center gap-3 px-3 pt-3">
          <div className="flex items-center gap-2.5 rounded-xl border border-border bg-muted/50 px-2.5 py-2 max-w-full">
            {preview ? (
              <img src={preview} alt="" className="h-11 w-11 rounded-lg object-cover shrink-0" />
            ) : (
              <span className="h-11 w-11 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <Paperclip className="h-5 w-5" />
              </span>
            )}
            <span className="min-w-0">
              <span className="block text-sm font-medium truncate max-w-[200px]">{file.name}</span>
              <span className="block text-[11px] text-muted-foreground tabular-nums">{formatFileSize(file.size)}</span>
            </span>
            <Button variant="ghost" size="icon" onClick={() => setFile(null)} aria-label="إزالة المرفق"
              className="h-7 w-7 rounded-full shrink-0">
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      )}

      <div className="flex items-end gap-1 px-2 py-2 sm:px-3">
        <Popover open={emojiOpen} onOpenChange={setEmojiOpen}>
          <PopoverTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="إدراج رمز تعبيري" disabled={busy}
              className="h-9 w-9 shrink-0 rounded-full text-muted-foreground hover:text-foreground">
              <Smile className="h-5 w-5" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" side="top" sideOffset={8} className="w-auto p-0 border-none shadow-lg">
            <Suspense fallback={<div className="h-[380px] w-[320px] grid place-items-center text-sm text-muted-foreground">جارٍ التحميل…</div>}>
              <EmojiPicker
                lazyLoadEmojis
                width={320}
                height={380}
                searchPlaceholder="ابحث"
                theme={(resolvedTheme === 'dark' ? 'dark' : 'light') as unknown as Theme}
                onEmojiClick={(data: EmojiClickData) => insertEmoji(data.emoji)}
              />
            </Suspense>
          </PopoverContent>
        </Popover>

        <Button variant="ghost" size="icon" aria-label="إرفاق صورة" disabled={busy}
          onClick={() => imageInputRef.current?.click()}
          className="h-9 w-9 shrink-0 rounded-full text-muted-foreground hover:text-foreground">
          <ImageIcon className="h-5 w-5" />
        </Button>
        <Button variant="ghost" size="icon" aria-label="إرفاق ملف" disabled={busy}
          onClick={() => fileInputRef.current?.click()}
          className="h-9 w-9 shrink-0 rounded-full text-muted-foreground hover:text-foreground">
          <Paperclip className="h-5 w-5" />
        </Button>

        <input ref={imageInputRef} type="file" accept="image/*" className="hidden"
          onChange={(e) => { pickFile(e.target.files?.[0]); e.target.value = ''; }} />
        <input ref={fileInputRef} type="file" className="hidden"
          onChange={(e) => { pickFile(e.target.files?.[0]); e.target.value = ''; }} />

        <Textarea
          ref={textareaRef}
          rows={1}
          value={body}
          disabled={busy}
          placeholder={placeholder}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void submit(null);
            }
          }}
          className="flex-1 min-h-0 h-9 resize-none rounded-2xl px-4 py-2 text-[15px] leading-relaxed"
        />

        {canSend ? (
          <Button size="icon" onClick={() => submit(null)} disabled={busy} aria-label="إرسال"
            className="h-9 w-9 shrink-0 rounded-full">
            <Send className="h-4 w-4" />
          </Button>
        ) : (
          <Button size="icon" variant="ghost" onClick={startRecording} disabled={busy} aria-label="تسجيل رسالة صوتية"
            className={cn('h-9 w-9 shrink-0 rounded-full text-muted-foreground hover:text-primary')}>
            <Mic className="h-5 w-5" />
          </Button>
        )}
      </div>
    </div>
  );
}
