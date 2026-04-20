/**
 * Reusable click-to-upload image input.
 *
 * The thumbnail IS the input — clicking it opens the native file
 * picker. On upload the component shows a spinner over the preview;
 * on hover (when idle) it shows a camera overlay hinting that the
 * area is clickable. When a value is set the parent can expose a
 * remove affordance via `onRemove`, rendered as a small × on the
 * top-right of the thumbnail that only appears on hover.
 *
 * Usage is controlled — the parent owns `value` (the image URL). The
 * component calls `onUpload(file)` with a compressed File and waits
 * for the returned promise to resolve before clearing its spinner.
 * The parent is responsible for updating its own state from that
 * callback (the `value` prop will flow back in on next render).
 *
 * Shared between:
 *   - Project edit form      (/admin/projects/:id/edit, shape="square")
 *   - Employee edit form     (/admin/employees/:id/edit, shape="circle")
 *
 * Validation is local: rejects non-image mime types, enforces a size
 * cap (default 4 MB), and surfaces errors via a toast. If the caller
 * wants stricter rules they can perform additional checks inside
 * their `onUpload` and throw — the toast will show the error message.
 */

import { useRef, useState, type ReactNode } from 'react';
import { Camera, ImagePlus, Loader2, X } from 'lucide-react';
import { toast } from 'sonner';

import { cn } from '@/lib/utils';
import { compressImage } from '@/utils/imageCompression';

export interface ClickableImageInputProps {
  /** Current image URL. `null` / empty means "nothing uploaded yet". */
  value: string | null | undefined;

  /**
   * Upload handler. Receives the (compressed) File and must resolve
   * once the parent has stored the new URL. If it throws, the thrown
   * error's message is surfaced as a destructive toast and the
   * component returns to its previous state.
   */
  onUpload: (file: File) => Promise<void>;

  /**
   * Optional remove handler. When provided, a small × button appears
   * on hover once `value` is set. The parent decides whether this
   * hits the server to actually delete the file or just clears local
   * form state.
   */
  onRemove?: () => void | Promise<void>;

  /** Preview shape — 'square' for projects, 'circle' for avatars. */
  shape?: 'square' | 'circle';

  /** Disables click + remove + file picker. */
  disabled?: boolean;

  /**
   * Fallback content shown inside the thumbnail when `value` is empty.
   * Defaults to a muted image-plus icon. Pass e.g. initials for an
   * engineer's avatar.
   */
  fallback?: ReactNode;

  /** Accessible label for the upload button. */
  label?: string;

  /** Max file size in MB. Default 4. */
  maxSizeMb?: number;

  /**
   * Additional classes applied to the thumbnail button. Consumers
   * override size + spacing from here — the defaults are a 128 px
   * square / circle that fits most form slots.
   */
  className?: string;
}

export function ClickableImageInput({
  value,
  onUpload,
  onRemove,
  shape = 'square',
  disabled = false,
  fallback,
  label = 'Upload image',
  maxSizeMb = 4,
  className,
}: ClickableImageInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const busy = uploading || disabled;

  const handleClick = () => {
    if (busy) return;
    inputRef.current?.click();
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Reset the input immediately so picking the same file twice in a
    // row still fires the change event.
    if (inputRef.current) inputRef.current.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.error('Please pick an image file.');
      return;
    }
    if (file.size > maxSizeMb * 1024 * 1024) {
      toast.error(`Image must be under ${maxSizeMb} MB.`);
      return;
    }

    setUploading(true);
    try {
      const compressed = await compressImage(file);
      await onUpload(compressed);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleRemoveClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    // Stop the click from bubbling to the thumbnail (which would open
    // the file picker right after a remove — confusing UX).
    event.stopPropagation();
    if (busy) return;
    void onRemove?.();
  };

  const hasImage = Boolean(value);
  const showRemoveButton = hasImage && !!onRemove && !busy;

  return (
    <div className={cn('group relative inline-block h-32 w-32', className)}>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        disabled={busy}
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
      />

      <button
        type="button"
        onClick={handleClick}
        disabled={busy}
        aria-label={label}
        className={cn(
          'relative flex h-full w-full items-center justify-center overflow-hidden border border-border bg-muted/40 text-muted-foreground transition-all',
          shape === 'circle' ? 'rounded-full' : 'rounded-lg',
          busy
            ? 'cursor-wait opacity-70'
            : 'cursor-pointer hover:border-primary/60 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
        )}
      >
        {hasImage ? (
          <img
            src={value ?? undefined}
            alt=""
            className="h-full w-full object-cover"
            draggable={false}
          />
        ) : (
          <div className="flex flex-col items-center gap-1">
            {fallback ?? <ImagePlus className="h-8 w-8" aria-hidden="true" />}
          </div>
        )}

        {/* Hover overlay — only when idle and not disabled. */}
        {!busy && (
          <div
            className={cn(
              'absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 transition-opacity group-hover:opacity-100',
              shape === 'circle' ? 'rounded-full' : 'rounded-lg',
            )}
            aria-hidden="true"
          >
            <Camera className="h-6 w-6 text-white" />
          </div>
        )}

        {/* Uploading spinner. */}
        {uploading && (
          <div
            className={cn(
              'absolute inset-0 flex items-center justify-center bg-background/80',
              shape === 'circle' ? 'rounded-full' : 'rounded-lg',
            )}
            aria-hidden="true"
          >
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        )}
      </button>

      {/* Remove — floats on the top-right corner, visible on hover. */}
      {showRemoveButton && (
        <button
          type="button"
          onClick={handleRemoveClick}
          aria-label="Remove image"
          className={cn(
            'absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-destructive text-destructive-foreground shadow-sm transition-opacity',
            'opacity-0 group-hover:opacity-100 hover:bg-destructive/90',
            'focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive focus-visible:ring-offset-2',
          )}
        >
          <X className="h-3 w-3" />
        </button>
      )}
    </div>
  );
}
