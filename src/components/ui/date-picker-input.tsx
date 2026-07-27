import * as React from "react";
import { format } from "date-fns";
import { Calendar as CalendarIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

interface DatePickerInputProps {
  value?: Date | null;
  onChange: (date: Date | undefined) => void;
  placeholder?: string;
  disabled?: boolean;
  minDate?: Date;
  maxDate?: Date;
  required?: boolean;
  className?: string;
}

export function DatePickerInput({
  value,
  onChange,
  placeholder = "Pick a date",
  disabled = false,
  minDate,
  maxDate,
  required = false,
  className,
}: DatePickerInputProps) {
  return (
    <Popover modal={false}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          className={cn(
            "w-full justify-start text-left font-normal",
            !value && "text-muted-foreground",
            className
          )}
          disabled={disabled}
        >
          <CalendarIcon className="mr-2 h-4 w-4" />
          {value ? format(value, "PPP") : <span>{placeholder}</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0 z-[102]" align="start">
        <Calendar
          mode="single"
          selected={value || undefined}
          onSelect={onChange}
          defaultMonth={value ?? undefined}
          // Clickable month + year dropdowns so picking an older year
          // doesn't require clicking the prev arrow dozens of times.
          captionLayout="dropdown-buttons"
          fromYear={minDate ? minDate.getFullYear() : new Date().getFullYear() - 70}
          toYear={maxDate ? maxDate.getFullYear() : new Date().getFullYear() + 5}
          disabled={(date) => {
            if (disabled) return true;
            if (minDate) {
              const min = new Date(minDate);
              min.setHours(0, 0, 0, 0);
              const checkDate = new Date(date);
              checkDate.setHours(0, 0, 0, 0);
              if (checkDate < min) return true;
            }
            if (maxDate) {
              const max = new Date(maxDate);
              max.setHours(0, 0, 0, 0);
              const checkDate = new Date(date);
              checkDate.setHours(0, 0, 0, 0);
              if (checkDate > max) return true;
            }
            return false;
          }}
          initialFocus
        />
      </PopoverContent>
    </Popover>
  );
}
