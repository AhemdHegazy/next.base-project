import { useCallback, useEffect, useRef, useState } from 'react';
import { Upload, X, Music, Loader2, CheckCircle2 } from 'lucide-react';
import { Progress } from '@/components/ui/progress';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { extractFieldErrors } from '@/lib/field-errors';
import { adminApi } from '@/services/adminApiService';
import type { UploadedAudio } from '@/types/resource';

interface AudioUploadProps {
  /** The staged upload, or null before one exists. */
  value: UploadedAudio | null;
  /** Audio already attached to the resource being edited, shown until it is replaced. */
  existing?: { name: string; url: string } | null;
  onChange: (value: UploadedAudio | null) => void;
  /** Kept in sync with the in-flight request so the form can disable its submit button. */
  onUploadingChange?: (uploading: boolean) => void;
  maxSizeMB?: number;
  error?: string;
  className?: string;
}

const ACCEPT = '.mp3,.m4a,.aac,.wav,.ogg,audio/*';

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

/**
 * Sends the audio file the moment it is chosen and reports genuine byte-level progress,
 * rather than animating a bar over a file that has not left the browser. The resource form
 * then saves a reference to the stored path, which is why the parent must block its submit
 * while `uploading` is true — the path does not exist until the request lands.
 */
export function AudioUpload({
  value,
  existing,
  onChange,
  onUploadingChange,
  maxSizeMB = 50,
  error,
  className,
}: AudioUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [fileName, setFileName] = useState('');

  const showError = error || localError;

  // Abandon an in-flight upload when the dialog holding this field goes away, so a closed
  // form does not keep pushing 50 MB at the server.
  useEffect(() => () => abortRef.current?.abort(), []);

  const setUploadingState = useCallback((next: boolean) => {
    setUploading(next);
    onUploadingChange?.(next);
  }, [onUploadingChange]);

  const upload = useCallback(async (file: File) => {
    setLocalError(null);

    if (file.size > maxSizeMB * 1024 * 1024) {
      setLocalError(`حجم الملف يتجاوز ${maxSizeMB} ميجابايت`);
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setFileName(file.name);
    setProgress(0);
    setUploadingState(true);

    try {
      const uploaded = await adminApi.supportingResources.uploadAudio(file, {
        onProgress: setProgress,
        signal: controller.signal,
      });
      onChange(uploaded);
    } catch (err) {
      // An abort is the user closing the dialog, not a failure worth reporting.
      if (!controller.signal.aborted) {
        const fields = extractFieldErrors(err);
        setLocalError(fields.file ?? (err instanceof Error ? err.message : 'فشل رفع الملف الصوتي'));
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setUploadingState(false);
      setProgress(0);
    }
  }, [maxSizeMB, onChange, setUploadingState]);

  const pick = (file: File | null | undefined) => { if (file) void upload(file); };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    pick(e.dataTransfer.files?.[0]);
  };

  const remove = () => {
    setLocalError(null);
    onChange(null);
    if (inputRef.current) inputRef.current.value = '';
  };

  const showDropzone = !value && !uploading;
  const showExisting = !value && !uploading && !!existing;

  return (
    <div className={cn('space-y-2', className)}>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        className="hidden"
        onChange={e => pick(e.target.files?.[0])}
      />

      {showDropzone && !showExisting && (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDrop={onDrop}
          onDragOver={e => { e.preventDefault(); if (e.dataTransfer.types.includes('Files')) setIsDragOver(true); }}
          onDragLeave={e => { e.preventDefault(); setIsDragOver(false); }}
          className={cn(
            'group w-full rounded-xl border-2 border-dashed bg-muted/40 p-6',
            'flex flex-col items-center justify-center gap-2 text-center',
            'transition-all duration-200 hover:border-primary/60 hover:bg-primary/5',
            isDragOver ? 'border-primary bg-primary/10 scale-[1.01]' : 'border-border',
            showError && 'border-destructive/60 bg-destructive/5',
          )}
        >
          <div className="h-11 w-11 rounded-full bg-background border flex items-center justify-center shadow-sm group-hover:scale-110 transition-transform">
            <Upload className="h-5 w-5 text-muted-foreground group-hover:text-primary transition-colors" />
          </div>
          <div className="text-sm font-medium">اسحب الملف الصوتي هنا أو انقر للاختيار</div>
          <div className="text-xs text-muted-foreground">
            mp3 · m4a · wav · ogg — حجم أقصى {maxSizeMB} ميجابايت
          </div>
        </button>
      )}

      {uploading && (
        <div className="rounded-xl border bg-card p-4 space-y-3 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
              <Loader2 className="h-5 w-5 text-primary animate-spin" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium truncate">{fileName}</div>
              <div className="text-xs text-muted-foreground">جارٍ الرفع — لا تغلق النافذة</div>
            </div>
            <span className="text-sm font-semibold tabular-nums text-primary">{progress}%</span>
          </div>
          <Progress value={progress} className="h-2" />
        </div>
      )}

      {value && !uploading && (
        <div className="space-y-2 rounded-xl border bg-card p-3 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
              <Music className="h-5 w-5 text-primary" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium truncate">{value.name}</div>
              <div className="text-xs text-emerald-600 flex items-center gap-1">
                <CheckCircle2 className="h-3 w-3" />
                تم الرفع • {formatSize(value.size)}
              </div>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={remove}
              aria-label="إزالة الملف الصوتي"
              className="text-destructive hover:text-destructive hover:bg-destructive/10"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
          <audio controls preload="none" src={value.url} className="w-full h-9">
            متصفحك لا يدعم تشغيل الصوت.
          </audio>
        </div>
      )}

      {showExisting && (
        <div className="space-y-2 rounded-xl border bg-muted/30 p-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-background border flex items-center justify-center shrink-0">
              <Music className="h-5 w-5 text-muted-foreground" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium truncate">{existing!.name}</div>
              <div className="text-xs text-muted-foreground">الملف الحالي — استبدله برفع ملف جديد</div>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={() => inputRef.current?.click()}>
              <Upload className="h-3 w-3 ml-1" />
              استبدال
            </Button>
          </div>
          <audio controls preload="none" src={existing!.url} className="w-full h-9">
            متصفحك لا يدعم تشغيل الصوت.
          </audio>
        </div>
      )}

      {showError && <p className="text-xs text-destructive">{showError}</p>}
    </div>
  );
}
