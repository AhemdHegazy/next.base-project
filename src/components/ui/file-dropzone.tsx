import { useCallback, useRef, useState } from 'react';
import { Upload, X, FileText, FileArchive, Loader2 } from 'lucide-react';
import { Progress } from '@/components/ui/progress';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface FileDropzoneProps {
  value: File | null;
  existingFile?: { name: string; url?: string | null } | null;
  onChange: (file: File | null) => void;
  accept?: string;
  maxSizeMB?: number;
  label?: string;
  hint?: string;
  className?: string;
  error?: string;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

export function FileDropzone({
  value,
  existingFile,
  onChange,
  accept = '.pdf,.doc,.docx',
  maxSizeMB = 20,
  label = 'اسحب وأفلت الملف هنا أو انقر للاختيار',
  hint,
  className,
  error,
}: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [progress, setProgress] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const showError = error || localError;

  const handleFile = useCallback(
    (file: File | null) => {
      setLocalError(null);
      if (!file) {
        onChange(null);
        return;
      }
      if (file.size > maxSizeMB * 1024 * 1024) {
        setLocalError(`حجم الملف يتجاوز ${maxSizeMB} ميجابايت`);
        return;
      }
      setIsUploading(true);
      setProgress(0);
      let value = 0;
      const interval = window.setInterval(() => {
        value += 12 + Math.random() * 18;
        if (value >= 100) {
          value = 100;
          window.clearInterval(interval);
          setTimeout(() => {
            setIsUploading(false);
            setProgress(0);
            onChange(file);
          }, 180);
        }
        setProgress(Math.min(100, Math.round(value)));
      }, 90);
    },
    [maxSizeMB, onChange],
  );

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const f = e.dataTransfer.files?.[0];
    if (f) handleFile(f);
  };

  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.types.includes('Files')) setIsDragOver(true);
  };

  const onDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
  };

  const remove = () => {
    setLocalError(null);
    onChange(null);
    if (inputRef.current) inputRef.current.value = '';
  };

  const hasFile = !!value;
  const showExisting = !value && !!existingFile;

  return (
    <div className={cn('space-y-2', className)}>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="hidden"
        onChange={e => handleFile(e.target.files?.[0] ?? null)}
      />

      {!hasFile && !isUploading && (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDrop={onDrop}
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
          className={cn(
            'group w-full rounded-xl border-2 border-dashed bg-muted/40 p-6',
            'flex flex-col items-center justify-center gap-2 text-center',
            'transition-all duration-200',
            'hover:border-primary/60 hover:bg-primary/5',
            isDragOver
              ? 'border-primary bg-primary/10 scale-[1.01]'
              : 'border-border',
            showError && 'border-destructive/60 bg-destructive/5',
          )}
        >
          <div className="h-11 w-11 rounded-full bg-background border flex items-center justify-center shadow-sm group-hover:scale-110 transition-transform">
            <Upload className="h-5 w-5 text-muted-foreground group-hover:text-primary transition-colors" />
          </div>
          <div className="text-sm font-medium">{label}</div>
          <div className="text-xs text-muted-foreground pt-2">
            {hint ?? `حجم أقصى ${maxSizeMB} ميجابايت`}
          </div>
        </button>
      )}

      {isUploading && (
        <div className="rounded-xl border bg-card p-4 space-y-3 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
              <Loader2 className="h-5 w-5 text-primary animate-spin" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium truncate">جارٍ رفع الملف…</div>
              <div className="text-xs text-muted-foreground pt-2">يرجى عدم إغلاق هذه النافذة</div>
            </div>
            <span className="text-sm font-semibold tabular-nums text-primary">{progress}%</span>
          </div>
          <Progress value={progress} className="h-2" />
        </div>
      )}

      {hasFile && !isUploading && (
        <div className="flex items-center gap-3 rounded-xl border bg-card p-3 shadow-sm">
          <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
            <FileText className="h-5 w-5 text-primary" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-medium truncate">{value!.name}</div>
            <div className="text-xs text-muted-foreground pt-2">
              {formatSize(value!.size)} • جاهز للرفع
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={remove}
            className="text-destructive hover:text-destructive hover:bg-destructive/10"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      )}

      {showExisting && !hasFile && !isUploading && (
        <div className="flex items-center gap-3 rounded-xl border bg-muted/30 p-3">
          <div className="h-10 w-10 rounded-lg bg-background flex items-center justify-center shrink-0 border">
            <FileArchive className="h-5 w-5 text-muted-foreground" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-medium truncate">{existingFile!.name}</div>
            <div className="text-xs text-muted-foreground pt-2">الملف الحالي — استبدله برفع ملف جديد</div>
          </div>
          {existingFile!.url && (
            <a
              href={existingFile!.url}
              target="_blank"
              rel="noreferrer"
              className="text-xs text-primary hover:underline shrink-0"
            >
              عرض
            </a>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => inputRef.current?.click()}
          >
            <Upload className="h-3 w-3 ml-1" />
            استبدال
          </Button>
        </div>
      )}

      {showError && (
        <p className="text-xs text-destructive">{showError}</p>
      )}
    </div>
  );
}