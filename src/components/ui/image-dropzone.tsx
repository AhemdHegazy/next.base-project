import { useCallback, useEffect, useRef, useState } from 'react';
import { Upload, X, Loader2, ImagePlus, GripVertical } from 'lucide-react';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';

export interface ImageItem {
  id: string;
  file: File;
  preview: string;
  progress: number;
  done: boolean;
  error?: string;
}

export interface ExistingImage {
  id: number | string;
  url: string;
  caption?: string | null;
}

interface ImageDropzoneProps {
  value: ImageItem[];
  existingImages?: ExistingImage[];
  removedIds?: Array<number | string>;
  onChange: (items: ImageItem[]) => void;
  onToggleExisting?: (id: number | string) => void;
  maxImages?: number;
  maxSizeMB?: number;
  accept?: string;
  className?: string;
  error?: string;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

const newId = () =>
  (typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `id-${Date.now()}-${Math.random().toString(36).slice(2)}`);

export function ImageDropzone({
  value,
  existingImages = [],
  removedIds = [],
  onChange,
  onToggleExisting,
  maxImages = 20,
  maxSizeMB = 10,
  accept = 'image/*',
  className,
  error,
}: ImageDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  // The progress interval below fires ~110ms after an image is added, long after
  // the closure's `value` has gone stale. Reading the live list through a ref
  // keeps a deferred tick from mapping over an out-of-date array and wiping the
  // images the user just added.
  const valueRef = useRef(value);
  useEffect(() => { valueRef.current = value; }, [value]);

  const totalCount = value.length + existingImages.filter(i => !removedIds.includes(i.id)).length;
  const slotsLeft = maxImages - totalCount;

  const simulateUpload = useCallback((item: ImageItem) => {
    let p = 0;
    const interval = window.setInterval(() => {
      p += 14 + Math.random() * 16;
      if (p >= 100) {
        p = 100;
        window.clearInterval(interval);
        onChange(
          valueRef.current.map(v =>
            v.id === item.id ? { ...v, progress: 100, done: true } : v,
          ),
        );
        return;
      }
      onChange(
        valueRef.current.map(v =>
          v.id === item.id ? { ...v, progress: Math.min(99, Math.round(p)) } : v,
        ),
      );
    }, 110);
  }, [onChange]);

  const ingest = useCallback(
    (files: FileList | File[]) => {
      const arr = Array.from(files).filter(f => f.type.startsWith('image/'));
      if (arr.length === 0) return;
      const available = Math.max(0, slotsLeft);
      const accepted = arr.slice(0, available);
      const rejectedCount = arr.length - accepted.length;
      const next: ImageItem[] = accepted.map(f => ({
        id: newId(),
        file: f,
        preview: URL.createObjectURL(f),
        progress: 0,
        done: false,
      }));
      const merged = [...value, ...next];
      onChange(merged);
      next.forEach(simulateUpload);
      if (rejectedCount > 0) {
        console.warn(`تجاهل ${rejectedCount} صورة (الحد الأقصى ${maxImages})`);
      }
    },
    [onChange, simulateUpload, slotsLeft, value, maxImages],
  );

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files?.length) {
      ingest(e.dataTransfer.files);
    }
  };

  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.types.includes('Files')) setIsDragOver(true);
  };

  const onDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
  };

  const removeAt = (idx: number) => {
    const item = value[idx];
    if (item?.preview) URL.revokeObjectURL(item.preview);
    const next = value.filter((_, i) => i !== idx);
    onChange(next);
  };

  const onItemDragStart = (e: React.DragEvent, index: number) => {
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(index));
  };

  const onItemDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (draggedIndex !== null && draggedIndex !== index) setDragOverIndex(index);
  };

  const onItemDragEnd = () => {
    if (
      draggedIndex !== null &&
      dragOverIndex !== null &&
      draggedIndex !== dragOverIndex
    ) {
      const next = [...value];
      const [moved] = next.splice(draggedIndex, 1);
      next.splice(dragOverIndex, 0, moved);
      onChange(next);
    }
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const onItemDragLeave = () => setDragOverIndex(null);

  const renderItem = (item: ImageItem, index: number) => (
    <div
      key={item.id}
      draggable
      onDragStart={e => onItemDragStart(e, index)}
      onDragOver={e => onItemDragOver(e, index)}
      onDragEnd={onItemDragEnd}
      onDragLeave={onItemDragLeave}
      className={cn(
        'group relative aspect-square rounded-xl overflow-hidden border bg-card shadow-sm cursor-grab active:cursor-grabbing transition-all',
        draggedIndex === index && 'opacity-50 scale-95',
        dragOverIndex === index && 'ring-2 ring-primary ring-offset-2 ring-offset-background',
      )}
    >
      <img
        src={item.preview}
        alt={item.file.name}
        className="w-full h-full object-cover pointer-events-none"
      />

      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/0 to-black/0 opacity-0 group-hover:opacity-100 transition-opacity" />

      {!item.done && (
        <div className="absolute inset-0 bg-black/40 flex flex-col items-center justify-center gap-1 p-2">
          <Loader2 className="h-5 w-5 text-white animate-spin" />
          <span className="text-[10px] text-white font-medium tabular-nums">{item.progress}%</span>
          <div className="absolute bottom-0 inset-x-0 px-1.5 pb-1.5">
            <Progress value={item.progress} className="h-1 bg-white/20" />
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => removeAt(index)}
        className={cn(
          'absolute top-1.5 left-1.5 h-6 w-6 rounded-full',
          'bg-destructive text-destructive-foreground shadow-md',
          'flex items-center justify-center',
          'opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity',
          'hover:scale-110 active:scale-95',
        )}
        aria-label="حذف الصورة"
      >
        <X className="h-3.5 w-3.5" />
      </button>

      <div className="absolute top-1.5 right-1.5 h-6 w-6 rounded-md bg-background/85 backdrop-blur flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
        <GripVertical className="h-3.5 w-3.5 text-foreground" />
      </div>

      <div className="absolute bottom-0 inset-x-0 px-1.5 py-1.5 bg-gradient-to-t from-black/70 to-transparent">
        <div className="text-[10px] text-white truncate font-medium">{item.file.name}</div>
        <div className="text-[9px] text-white/70">{formatSize(item.file.size)}</div>
      </div>
    </div>
  );

  const renderExisting = (img: ExistingImage) => {
    const removed = removedIds.includes(img.id);
    return (
      <div
        key={`ex-${img.id}`}
        className={cn(
          'group relative aspect-square rounded-xl overflow-hidden border bg-card shadow-sm transition-all',
          removed && 'opacity-40 grayscale',
        )}
      >
        <img
          src={img.url}
          alt={img.caption ?? ''}
          className="w-full h-full object-cover"
        />
        {removed && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/40">
            <span className="text-xs font-medium text-white">ستُحذف</span>
          </div>
        )}
        <button
          type="button"
          onClick={() => onToggleExisting?.(img.id)}
          className={cn(
            'absolute top-1.5 left-1.5 h-6 w-6 rounded-full',
            'bg-destructive text-destructive-foreground shadow-md',
            'flex items-center justify-center',
            'opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity',
            removed && 'opacity-100',
            'hover:scale-110 active:scale-95',
          )}
          aria-label="حذف الصورة الحالية"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  };

  return (
    <div className={cn('space-y-3', className)}>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple
        className="hidden"
        onChange={e => {
          if (e.target.files) ingest(e.target.files);
          e.target.value = '';
        }}
      />

      {slotsLeft > 0 && (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDrop={onDrop}
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
          className={cn(
            'group w-full rounded-xl border-2 border-dashed bg-muted/40 p-5',
            'flex items-center gap-3 text-right',
            'transition-all duration-200',
            'hover:border-primary/60 hover:bg-primary/5',
            isDragOver
              ? 'border-primary bg-primary/10 scale-[1.005]'
              : 'border-border',
            error && 'border-destructive/60 bg-destructive/5',
          )}
        >
          <div className="h-10 w-10 rounded-full bg-background border flex items-center justify-center shadow-sm group-hover:scale-110 transition-transform shrink-0">
            <ImagePlus className="h-5 w-5 text-muted-foreground group-hover:text-primary transition-colors" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-medium">
              اسحب وأفلت الصور هنا أو انقر للاختيار
            </div>
            <div className="text-xs text-muted-foreground pt-2mt-0.5">
              {totalCount}/{maxImages} صورة • حد أقصى {maxSizeMB} ميجابايت لكل صورة
            </div>
          </div>
          <Upload className="h-4 w-4 text-muted-foreground group-hover:text-primary transition-colors" />
        </button>
      )}

      {totalCount > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
          {value.map((it, i) => renderItem(it, i))}
          {existingImages
            .filter(img => !removedIds.includes(img.id))
            .map(img => renderExisting(img))}
        </div>
      )}

      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}