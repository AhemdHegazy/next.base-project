/**
 * AR ⇄ EN language toggle for the docs toolbar.
 *
 * Shows the language you'll switch *to*, stays in sync with
 * `DocsLangContext`, and carries an accessible label. Pure token
 * styling — inherits foreground/muted from the active theme.
 */
import { Languages } from 'lucide-react';
import { useDocsLang } from '@/contexts/DocsLangContext';
import { docsStrings } from '@/docs/strings';
import { cn } from '@/lib/utils';

export function DocsLangToggle({ className }: { className?: string }) {
  const { lang, toggleLang } = useDocsLang();
  const t = docsStrings(lang);
  const toLabel = lang === 'ar' ? 'EN' : 'ع';

  return (
    <button
      type="button"
      onClick={toggleLang}
      aria-label={lang === 'ar' ? t.toggleToEnglish : t.toggleToArabic}
      title={lang === 'ar' ? t.toggleToEnglish : t.toggleToArabic}
      className={cn(
        'inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        className,
      )}
    >
      <Languages className="h-4 w-4" />
      <span className="tabular-nums">{toLabel}</span>
    </button>
  );
}
