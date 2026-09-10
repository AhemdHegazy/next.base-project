import * as React from 'react';
import { Check, ChevronsUpDown } from 'lucide-react';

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

export interface SearchableSelectOption {
  value: string;
  label: string;
  /** Extra text included in the in-list search (e.g. employee code). */
  keywords?: string;
  /** Optional badge shown on the trigger and in the list (e.g. role). */
  tag?: string;
}

interface SearchableSelectProps {
  options: SearchableSelectOption[];
  value: string;
  onChange: (value: string) => void;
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
 * Single-select combobox with an in-list search box. Matches the filter-bar
 * look of `Select` / `MultiSelect` (outline trigger, Command list).
 */
export function SearchableSelect({
  options,
  value,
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
}: SearchableSelectProps) {
  const [open, setOpen] = React.useState(false);
  const selected = options.find((option) => option.value === value);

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
            'h-10 w-full justify-between gap-2 overflow-hidden px-3 font-normal',
            !selected && 'text-muted-foreground',
            className,
          )}
        >
          <span className="flex min-w-0 flex-1 items-center gap-2 text-left">
            <span className="min-w-0 truncate" title={selected?.label}>
              {selected?.label ?? placeholder}
            </span>
            {selected?.tag && (
              <Badge variant="outline" className="shrink-0 text-[10px] font-medium capitalize">
                {selected.tag}
              </Badge>
            )}
          </span>
          <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className={cn(
          'w-[var(--radix-popover-trigger-width)] min-w-[240px] p-0',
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
                const isSelected = option.value === value;
                return (
                  <CommandItem
                    key={option.value}
                    value={`${option.label} ${option.keywords ?? ''} ${option.tag ?? ''} ${option.value}`}
                    onSelect={() => {
                      onChange(option.value);
                      setOpen(false);
                    }}
                    className="cursor-pointer"
                  >
                    <Check
                      className={cn(
                        'mr-2 h-4 w-4 shrink-0',
                        isSelected ? 'opacity-100' : 'opacity-0',
                      )}
                    />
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
        </Command>
      </PopoverContent>
    </Popover>
  );
}
