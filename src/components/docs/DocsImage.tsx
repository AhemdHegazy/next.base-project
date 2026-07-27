/**
 * Theme-aware image renderer for docs Markdown.
 *
 * Docs screenshots ship in two themed sets (`.../screenshots/light/…` and
 * `.../screenshots/dark/…`) plus a theme-less base set kept only as a
 * fallback. This component picks the variant matching the active theme and
 * live-swaps it when the user toggles light/dark — it subscribes to
 * `useTheme()` so a re-render (not a page reload) drives the change.
 *
 * Missing-variant handling: it tries the themed URL first, then the base
 * URL on error, then leaves the (broken) image with its normal styling.
 * A source index tracked in state guarantees `onError` steps forward once
 * per candidate and never loops.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTheme } from '@/contexts/ThemeContext';
import { baseScreenshotSrc, themedScreenshotSrc } from '@/docs/lib/parse';

interface DocsImageProps {
  src?: string;
  alt?: string;
}

export function DocsImage({ src = '', alt = '' }: DocsImageProps) {
  const { resolvedMode } = useTheme();

  // Ordered candidate sources: themed variant first, base fallback second.
  // Non-screenshot URLs collapse to a single, theme-independent candidate.
  const candidates = useMemo(() => {
    const themed = themedScreenshotSrc(src, resolvedMode);
    const base = baseScreenshotSrc(src);
    return base === themed ? [themed] : [themed, base];
  }, [src, resolvedMode]);

  const [index, setIndex] = useState(0);

  // Restart at the preferred (themed) candidate whenever the theme or the
  // source changes, so toggling the theme swaps the image back to the match.
  useEffect(() => {
    setIndex(0);
  }, [candidates]);

  const handleError = useCallback(() => {
    setIndex((current) => (current < candidates.length - 1 ? current + 1 : current));
  }, [candidates.length]);

  return (
    <img
      src={candidates[index]}
      alt={alt}
      loading="lazy"
      onError={handleError}
      className="my-4 h-auto w-full max-w-full rounded-lg border border-border bg-muted/30 shadow-sm"
    />
  );
}
