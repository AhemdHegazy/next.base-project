import { CSSProperties, forwardRef, useEffect, useRef, useState } from 'react';
import { FieldPosition, PassportFont } from '@/types/passport';
import { cn } from '@/lib/utils';

export interface PassportRenderValues {
  student_name?: string;
  domain?: string;
  school?: string;
  city?: string;
  role?: string;
  future_path?: string;
}

/** Same font stacks whose primary faces are embedded in the mPDF PDF. */
export const PASSPORT_FONT_STACK: Record<PassportFont, string> = {
  amiri: "'Amiri', 'GE SS Two', serif",
  tajawal: "'Tajawal', 'GE SS Two', sans-serif",
  cairo: "'Cairo', 'GE SS Two', sans-serif",
};

/** A4 landscape aspect ratio — matches the mPDF page and the inner-image spread. */
export const PASSPORT_ASPECT = 297 / 210;

/**
 * Absolute-position style for one placed field, derived purely from its
 * percentages + the rendered box height. Shared by the read-only preview and
 * the admin placement editor's draggable chips so both sit identically — and,
 * because these are the same percentages the blade converts to mm, so does the PDF.
 *
 * The anchor is the field's top edge; `right`/`left` are fully supported and
 * `center` is treated as right-anchored at `x` (mPDF handles transforms poorly,
 * so the blade does the same — keeping preview == PDF).
 */
export function passportFieldStyle(f: FieldPosition, heightPx: number): CSSProperties {
  const fontSize = heightPx > 0 ? (f.font_pct / 100) * heightPx : 0;
  const edge: CSSProperties = f.align === 'left'
    ? { left: `${f.x}%` }
    : { right: `${100 - f.x}%` };

  return {
    position: 'absolute',
    top: `${f.y}%`,
    ...edge,
    fontFamily: PASSPORT_FONT_STACK[f.font],
    fontSize: fontSize ? `${fontSize}px` : undefined,
    color: f.color,
    textAlign: f.align,
    whiteSpace: 'nowrap',
    lineHeight: 1.15,
  };
}

/** Observe an element's rendered height so field font sizes scale with the box. */
function useBoxHeight<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [height, setHeight] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) setHeight(entry.contentRect.height);
    });
    ro.observe(el);
    setHeight(el.getBoundingClientRect().height);
    return () => ro.disconnect();
  }, []);

  return [ref, height] as const;
}

/**
 * The passport cover page: the uploaded cover image shown full-bleed (or the
 * domain colour when none is set). No text overlay — the cover artwork already
 * carries its own titles, so nothing is drawn on top. A4-landscape box; the ref
 * forwards to the outer box so it can be rasterized on its own for download.
 */
export const PassportCover = forwardRef<HTMLDivElement, {
  coverImageUrl?: string | null;
  coverColor?: string | null;
  /** @deprecated The cover no longer renders a title/domain overlay — image only. */
  domain?: string;
  className?: string;
}>(function PassportCover({ coverImageUrl, coverColor, className }, ref) {
  return (
    <div
      ref={ref}
      dir="rtl"
      className={cn('relative w-full overflow-hidden rounded-lg border shadow-sm', className)}
      style={{
        aspectRatio: `${297} / ${210}`,
        background: coverImageUrl
          ? `url(${coverImageUrl}) center/cover no-repeat`
          : (coverColor ?? '#1F6B4C'),
      }}
    />
  );
});

/**
 * The designed inner passport page: the uploaded inner image full-bleed with
 * each placed value sitting on top, using the same percentages + fonts as the
 * PDF. When no inner image is set it shows a hint instead. Ref forwards to the
 * outer box so it can be rasterized on its own for download.
 */
export const PassportInner = forwardRef<HTMLDivElement, {
  innerImageUrl: string | null;
  positions: FieldPosition[];
  values: PassportRenderValues;
  className?: string;
}>(function PassportInner({ innerImageUrl, positions, values, className }, ref) {
  const [boxRef, height] = useBoxHeight<HTMLDivElement>();

  return (
    <div
      ref={(node) => {
        boxRef.current = node;
        if (typeof ref === 'function') ref(node);
        else if (ref) ref.current = node;
      }}
      dir="rtl"
      className={cn('relative w-full overflow-hidden rounded-lg border bg-muted', className)}
      style={{ aspectRatio: `${297} / ${210}` }}
    >
      {innerImageUrl ? (
        // No crossOrigin: the image is served from the API origin without CORS
        // headers, so a crossOrigin request fails to decode (blank) even though the
        // file exists. The sample download rasterizes via html2canvas, which does
        // its own CORS handling (useCORS), so display and export stay independent.
        <img
          src={innerImageUrl}
          alt="الصفحة الداخلية للجواز"
          className="absolute inset-0 h-full w-full object-cover"
          draggable={false}
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-muted-foreground">
          ارفع «الصورة الداخلية» لتظهر هنا مع بيانات الطالب فوقها
        </div>
      )}

      {positions.map((f, i) => (
        <div key={`${f.key}-${i}`} style={passportFieldStyle(f, height)}>
          {values[f.key] ?? ''}
        </div>
      ))}
    </div>
  );
});

/**
 * Renders the designed inner passport page (and optionally the cover above it)
 * as a single stacked block — the admin design preview. The student viewer uses
 * PassportCover / PassportInner directly so each page can be downloaded on its own.
 */
export function PassportRender({
  innerImageUrl,
  positions,
  values,
  coverImageUrl,
  coverColor,
  showCover = false,
  coverDomain,
  className,
}: {
  innerImageUrl: string | null;
  positions: FieldPosition[];
  values: PassportRenderValues;
  coverImageUrl?: string | null;
  coverColor?: string | null;
  showCover?: boolean;
  coverDomain?: string;
  className?: string;
}) {
  return (
    <div className={cn('space-y-4', className)} dir="rtl">
      {showCover && (
        <PassportCover
          coverImageUrl={coverImageUrl}
          coverColor={coverColor}
          domain={coverDomain ?? values.domain ?? ''}
        />
      )}
      <PassportInner innerImageUrl={innerImageUrl} positions={positions} values={values} />
    </div>
  );
}

/**
 * Fixed-width wrapper around the inner render, sized for a deterministic
 * html2canvas screenshot (used by the student viewer / download in P3).
 */
export function PassportRenderPage({
  widthPx = 1100,
  ...props
}: Parameters<typeof PassportRender>[0] & { widthPx?: number }) {
  return (
    <div style={{ width: widthPx }}>
      <PassportRender {...props} />
    </div>
  );
}
