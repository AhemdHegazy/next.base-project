import * as React from 'react';
import { Check, ChevronsUpDown, X } from 'lucide-react';

import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

export interface MultiSelectOption {
  value: string;
  label: string;
  /** Extra text included in the in-list search (e.g. project code). */
  keywords?: string;
  /** Optional badge shown in the list (e.g. role). */
  tag?: string;
}

interface MultiSelectProps {
  options: MultiSelectOption[];
  /** Currently-selected option values. */
  selected: string[];
  onChange: (values: string[]) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  className?: string;
  contentClassName?: string;
  id?: string;
  /** Use inside a Dialog so the list stays above the modal and keeps focus. */
  modal?: boolean;
  'aria-label'?: string;
}

/**
 * Searchable multi-select combobox built on Popover + Command, matching
 * the filter-bar look of the single `Select`. The trigger summarises the
 * selection ("3 selected"); the dropdown lists checkable options with a
 * search box and a clear-all action.
 */
export function MultiSelect({
  options,
  selected,
  onChange,
  placeholder = 'Select…',
  searchPlaceholder = 'Search…',
  emptyText = 'No results.',
  disabled = false,
  className,
  contentClassName,
  id,
  modal = false,
  'aria-label': ariaLabel,
}: MultiSelectProps) {
  const [open, setOpen] = React.useState(false);

  const toggle = (value: string) => {
    onChange(
      selected.includes(value)
        ? selected.filter((v) => v !== value)
        : [...selected, value],
    );
  };

  const label =
    selected.length === 0
      ? placeholder
      : selected.length === 1
        ? options.find((o) => o.value === selected[0])?.label ?? '1 selected'
        : `${selected.length} selected`;

  return (
    <Popover open={open} onOpenChange={setOpen} modal={modal}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-label={ariaLabel}
          disabled={disabled}
          className={cn(
            'h-9 justify-between gap-2 overflow-hidden text-sm font-normal',
            selected.length === 0 && 'text-muted-foreground',
            className,
          )}
        >
          <span className="flex min-w-0 flex-1 items-center gap-1.5 truncate">
            {selected.length > 1 && (
              <Badge variant="secondary" className="h-5 shrink-0 px-1.5 text-[11px] tabular-nums">
                {selected.length}
              </Badge>
            )}
            <span className="truncate" title={selected.length === 1 ? label : undefined}>
              {label}
            </span>
          </span>
          <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className={cn(
          'w-[var(--radix-popover-trigger-width)] min-w-[200px] p-0',
          contentClassName,
        )}
        align="start"
        onCloseAutoFocus={(event) => {
          if (modal) event.preventDefault();
        }}
      >
        <Command
          filter={(value, search) => {
            if (!search.trim()) return 1;
            return value.toLowerCase().includes(search.trim().toLowerCase()) ? 1 : 0;
          }}
        >
          <CommandInput placeholder={searchPlaceholder} />
          <CommandList>
            <CommandEmpty>{emptyText}</CommandEmpty>
            <CommandGroup>
              {options.map((option) => {
                const isSelected = selected.includes(option.value);
                return (
                  <CommandItem
                    key={option.value}
                    value={`${option.label} ${option.keywords ?? ''} ${option.tag ?? ''} ${option.value}`}
                    onSelect={() => toggle(option.value)}
                    className="cursor-pointer"
                  >
                    <div
                      className={cn(
                        'mr-2 flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border border-primary',
                        isSelected
                          ? 'bg-primary text-primary-foreground'
                          : 'opacity-60 [&_svg]:invisible',
                      )}
                    >
                      <Check className="h-3 w-3" />
                    </div>
                    <span className="min-w-0 flex-1 truncate" title={option.label}>
                      {option.label}
                    </span>
                    {option.tag && (
                      <Badge variant="outline" className="ml-2 shrink-0 text-[10px] font-medium capitalize">
                        {option.tag}
                      </Badge>
                    )}
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </CommandList>
          {selected.length > 0 && (
            <div className="border-t p-1">
              <Button
                variant="ghost"
                size="sm"
                className="h-8 w-full justify-start text-xs text-muted-foreground"
                onClick={() => onChange([])}
              >
                <X className="mr-1.5 h-3.5 w-3.5" />
                Clear selection
              </Button>
            </div>
          )}
        </Command>
      </PopoverContent>
    </Popover>
  );
}
