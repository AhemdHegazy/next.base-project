import { useEffect, useRef, useState } from 'react';
import { Clock, Loader2, Search, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface Props {
  value: string;
  onChange: (value: string) => void;
  history: string[];
  onPickHistory: (term: string) => void;
  onClearHistory: () => void;
  searching?: boolean;
  className?: string;
}

/**
 * Search input with a recent-searches dropdown.
 *
 * The list opens only while the field is focused and empty — once someone is
 * typing, the results below are more useful than their own history.
 */
export function DocSearchBar({
  value,
  onChange,
  history,
  onPickHistory,
  onClearHistory,
  searching,
  className,
}: Props) {
  const [focused, setFocused] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  // Blur alone is not enough: clicking a history row blurs the input before the
  // click lands, so the dropdown would close and swallow the selection.
  useEffect(() => {
    if (!focused) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setFocused(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [focused]);

  const showHistory = focused && value.trim() === '' && history.length > 0;

  return (
    <div ref={wrapRef} className={cn('relative', className)}>
      <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        dir="rtl"
        value={value}
        onFocus={() => setFocused(true)}
        onChange={(event) => onChange(event.target.value)}
        placeholder="ابحث في الدليل…"
        aria-label="ابحث في الدليل"
        className="h-11 pr-10 pl-10"
      />
      {searching ? (
        <Loader2 className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />
      ) : value ? (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="مسح البحث"
          className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>
      ) : null}

      {showHistory ? (
        <div className="absolute inset-x-0 top-full z-30 mt-2 overflow-hidden rounded-xl border border-border bg-popover shadow-lg">
          <div className="flex items-center justify-between border-b border-border px-3 py-2">
            <span className="text-xs font-medium text-muted-foreground">عمليات البحث الأخيرة</span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-auto px-2 py-1 text-xs"
              onClick={onClearHistory}
            >
              مسح السجل
            </Button>
          </div>
          <ul className="max-h-64 overflow-y-auto py-1">
            {history.map((term) => (
              <li key={term}>
                <button
                  type="button"
                  onClick={() => {
                    onPickHistory(term);
                    setFocused(false);
                  }}
                  className="flex w-full items-center gap-2 px-3 py-2 text-right text-sm transition-colors hover:bg-accent"
                >
                  <Clock className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  <span className="truncate">{term}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
