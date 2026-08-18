import * as React from 'react';
import { format, isValid, parse } from 'date-fns';
import { Calendar as CalendarIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Input } from '@/components/ui/input';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';

const ISO = 'yyyy-MM-dd';

/** Digits-only, capped at 8 (yyyymmdd), re-masked as `yyyy-MM-dd` while typing. */
function mask(input: string): string {
  const digits = input.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 4) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 4)}-${digits.slice(4)}`;
  return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6)}`;
}

/** Parses strictly: `parse` alone accepts overflow like 2026-02-31, so re-format to confirm. */
function toDate(text: string): Date | undefined {
  if (text.length !== ISO.length) return undefined;
  const parsed = parse(text, ISO, new Date());
  if (!isValid(parsed) || format(parsed, ISO) !== text) return undefined;
  return parsed;
}

interface DateFieldProps {
  /** `yyyy-MM-dd`, or `''` when empty — same contract as `<Input type="date">`. */
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  'aria-label'?: string;
}

/**
 * Date input that accepts typing *and* a calendar popover.
 *
 * Typing is masked as the user goes (`20260315` → `2026-03-15`) and only
 * committed upstream once it parses to a real date, so a half-typed year
 * never fires a filter request.
 */
export function DateField({
  value,
  onChange,
  placeholder = 'YYYY-MM-DD',
  disabled = false,
  className,
  'aria-label': ariaLabel,
}: DateFieldProps) {
  const [text, setText] = React.useState(value);
  const [open, setOpen] = React.useState(false);

  // Follow external resets (e.g. the "مسح" button). Runs only when `value`
  // changes, so partially-typed text is left alone until it commits.
  React.useEffect(() => {
    setText((current) => {
      const committed = toDate(current);
      return committed && format(committed, ISO) === value ? current : value;
    });
  }, [value]);

  const selected = toDate(text);
  const invalid = text.length === ISO.length && !selected;

  const handleType = (raw: string) => {
    const next = mask(raw);
    setText(next);
    const parsed = toDate(next);
    if (parsed) onChange(format(parsed, ISO));
    else if (next === '' && value !== '') onChange('');
  };

  // Drop partial text on blur so the box never disagrees with the active filter.
  const handleBlur = () => {
    if (text !== '' && !toDate(text)) setText(value);
  };

  const handlePick = (date: Date | undefined) => {
    if (!date) return;
    const iso = format(date, ISO);
    setText(iso);
    onChange(iso);
    setOpen(false);
  };

  return (
    <div className={cn('relative', className)}>
      <Input
        dir="ltr"
        inputMode="numeric"
        value={text}
        onChange={(e) => handleType(e.target.value)}
        onBlur={handleBlur}
        placeholder={placeholder}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-invalid={invalid || undefined}
        className={cn('w-full pr-9', invalid && 'border-destructive')}
      />
      <Popover open={open} onOpenChange={setOpen} modal={false}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={disabled}
            aria-label="اختيار التاريخ"
            className="absolute inset-y-0 right-0 h-full w-9 text-muted-foreground hover:bg-transparent hover:text-foreground"
          >
            <CalendarIcon className="h-4 w-4" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0 z-[102]" align="start">
          <Calendar
            mode="single"
            selected={selected}
            defaultMonth={selected}
            onSelect={handlePick}
            initialFocus
          />
        </PopoverContent>
      </Popover>
    </div>
  );
}
