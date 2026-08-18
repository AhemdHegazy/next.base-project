import * as React from 'react';
import { format, parse, isValid } from 'date-fns';
import { CalendarIcon, Clock, X } from 'lucide-react';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { AR_LOCALE } from '@/lib/format-ar';

interface DateTimePickerProps {
  value: string; // "YYYY-MM-DDTHH:mm" or ""
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  minDate?: Date;
}

function parseValue(value: string): Date | undefined {
  if (!value) return undefined;
  const d = parse(value, "yyyy-MM-dd'T'HH:mm", new Date());
  return isValid(d) ? d : undefined;
}

function formatArabic(date: Date): string {
  return new Intl.DateTimeFormat(AR_LOCALE, {
    year: 'numeric', month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit',
  }).format(date);
}

export function DateTimePicker({
  value,
  onChange,
  placeholder = 'اختر تاريخاً...',
  className,
  minDate,
}: DateTimePickerProps) {
  const [open, setOpen] = React.useState(false);
  const [time, setTime] = React.useState('00:00');

  const selected = parseValue(value);

  // Sync time from value
  React.useEffect(() => {
    if (selected) setTime(format(selected, 'HH:mm'));
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleDaySelect = (day: Date | undefined) => {
    if (!day) return;
    const [h, m] = time.split(':').map(Number);
    const updated = new Date(day);
    updated.setHours(h, m, 0, 0);
    onChange(format(updated, "yyyy-MM-dd'T'HH:mm"));
  };

  const handleTimeChange = (newTime: string) => {
    setTime(newTime);
    if (selected) {
      const [h, m] = newTime.split(':').map(Number);
      const updated = new Date(selected);
      updated.setHours(h, m, 0, 0);
      onChange(format(updated, "yyyy-MM-dd'T'HH:mm"));
    }
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange('');
    setTime('00:00');
  };

  const handleToday = () => {
    const now = new Date();
    const t = format(now, 'HH:mm');
    setTime(t);
    onChange(format(now, "yyyy-MM-dd'T'HH:mm"));
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            'group flex items-center gap-2 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background transition-colors',
            'hover:border-ring hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
            open && 'border-ring',
            className,
          )}
        >
          <CalendarIcon className="h-4 w-4 flex-shrink-0 text-muted-foreground transition-colors group-hover:text-foreground" />
          <span className={cn('flex-1 text-right truncate', !selected && 'text-muted-foreground')}>
            {selected ? formatArabic(selected) : placeholder}
          </span>
          {selected && (
            <span
              onClick={handleClear}
              className="flex-shrink-0 h-4 w-4 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
            >
              <X className="h-3.5 w-3.5" />
            </span>
          )}
        </button>
      </PopoverTrigger>

      <PopoverContent className="w-auto p-0 overflow-hidden" align="start" dir="ltr">
        <Calendar
          mode="single"
          selected={selected}
          onSelect={handleDaySelect}
          disabled={minDate ? { before: minDate } : undefined}
          initialFocus
        />

        {/* Time row */}
        <div className="border-t bg-muted/30 px-3 py-2.5 flex items-center gap-2" dir="rtl">
          <Clock className="h-3.5 w-3.5 text-muted-foreground flex-shrink-0" />
          <span className="text-xs text-muted-foreground pt-2">الوقت</span>
          <input
            type="time"
            value={time}
            onChange={(e) => handleTimeChange(e.target.value)}
            className="ms-auto border border-input rounded px-2 py-1 text-xs bg-background focus:outline-none focus:ring-1 focus:ring-ring font-mono"
            dir="ltr"
          />
        </div>

        {/* Quick actions */}
        <div className="border-t px-3 py-2 flex items-center justify-between gap-2" dir="rtl">
          <button
            type="button"
            onClick={handleToday}
            className="text-xs text-primary hover:underline font-medium"
          >
            اليوم
          </button>
          {selected && (
            <button
              type="button"
              onClick={() => { onChange(''); setTime('00:00'); }}
              className="text-xs text-muted-foreground pt-2hover:text-destructive transition-colors"
            >
              مسح
            </button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
