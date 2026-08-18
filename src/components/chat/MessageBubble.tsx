import { useState } from 'react';
import { Check, CheckCheck, Clock, Download, FileText } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import type { ChatMessage } from '@/types/chat';
import { VoiceNotePlayer } from './VoiceNotePlayer';
import { formatFileSize, messageTime, splitLinks } from './chat-format';

interface MessageBubbleProps {
  message: ChatMessage;
}

/**
 * One message. The app is RTL-only, so sides are stated physically: my bubbles
 * sit on the left (flex `end` in RTL) with the squared corner facing my side,
 * theirs mirror it. Attachments get the room they need; text stays tight.
 */
export function MessageBubble({ message }: MessageBubbleProps) {
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const mine = message.is_mine;
  const attachment = message.attachment;

  return (
    <div className={cn('flex w-full chat-bubble-in', mine ? 'justify-end' : 'justify-start')}>
      <div
        className={cn(
          'relative max-w-[85%] sm:max-w-[68%] rounded-2xl shadow-sm',
          message.type === 'image' ? 'p-1.5' : 'px-3.5 py-2.5',
          mine
            ? 'bg-primary text-primary-foreground rounded-bl-md'
            : 'bg-card text-card-foreground border border-border rounded-br-md',
          message.pending && 'opacity-70'
        )}
      >
        {message.type === 'text' && message.body && (
          <p className="text-[15px] leading-relaxed whitespace-pre-wrap break-words">
            {splitLinks(message.body).map((segment, i) => (
              segment.href ? (
                <a
                  key={i}
                  href={segment.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn('underline underline-offset-2', mine ? 'text-primary-foreground' : 'text-primary')}
                >
                  {segment.text}
                </a>
              ) : (
                <span key={i}>{segment.text}</span>
              )
            ))}
          </p>
        )}

        {message.type === 'image' && attachment && (
          <button
            type="button"
            onClick={() => setLightboxOpen(true)}
            className="block rounded-xl overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <img
              src={attachment.url}
              alt={attachment.name ?? 'صورة'}
              loading="lazy"
              className="max-h-[240px] w-auto max-w-full object-cover"
            />
          </button>
        )}

        {message.type === 'file' && attachment && (
          <a
            href={attachment.url}
            download={attachment.name ?? undefined}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-3 min-w-[180px] group"
          >
            <span className={cn(
              'h-10 w-10 shrink-0 rounded-lg flex items-center justify-center',
              mine ? 'bg-primary-foreground/20' : 'bg-primary/10 text-primary'
            )}>
              <FileText className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium truncate group-hover:underline">
                {attachment.name ?? 'ملف'}
              </span>
              <span className={cn(
                'block text-[11px] tabular-nums',
                mine ? 'text-primary-foreground/70' : 'text-muted-foreground'
              )}>
                {formatFileSize(attachment.size) || 'تنزيل'}
              </span>
            </span>
            <Download className={cn('h-4 w-4 shrink-0', mine ? 'opacity-70' : 'text-muted-foreground')} />
          </a>
        )}

        {message.type === 'voice' && attachment && (
          <VoiceNotePlayer
            url={attachment.url}
            durationSeconds={message.duration_seconds}
            onPrimary={mine}
          />
        )}

        {/* Caption on an attachment that also carried text. */}
        {message.type !== 'text' && message.body && (
          <p className={cn(
            'text-[14px] leading-relaxed whitespace-pre-wrap break-words',
            message.type === 'image' ? 'px-2 pt-2' : 'pt-2'
          )}>
            {message.body}
          </p>
        )}

        <div className={cn(
          'flex items-center gap-1 justify-end mt-1',
          message.type === 'image' && 'px-2 pb-1'
        )}>
          <span className={cn(
            'text-[10px] tabular-nums',
            mine ? 'text-primary-foreground/70' : 'text-muted-foreground'
          )}>
            {messageTime(message.created_at)}
          </span>
          {mine && (
            message.pending
              ? <Clock className="h-3 w-3 text-primary-foreground/60" aria-label="قيد الإرسال" />
              : message.read
                ? <CheckCheck className="h-3.5 w-3.5 text-sky-200" aria-label="تمت القراءة" />
                : <Check className="h-3.5 w-3.5 text-primary-foreground/70" aria-label="تم الإرسال" />
          )}
        </div>
      </div>

      {message.type === 'image' && attachment && (
        <Dialog open={lightboxOpen} onOpenChange={setLightboxOpen}>
          <DialogContent className="max-w-3xl p-2 sm:p-3" dir="rtl">
            <DialogTitle className="sr-only">{attachment.name ?? 'صورة'}</DialogTitle>
            <img
              src={attachment.url}
              alt={attachment.name ?? 'صورة'}
              className="w-full h-auto max-h-[80vh] object-contain rounded-lg"
            />
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
