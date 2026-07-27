import * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { DayPicker, type DropdownProps } from "react-day-picker";

import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type CalendarProps = React.ComponentProps<typeof DayPicker>;

// Month / year picker for the caption. react-day-picker's default renders a
// native <select>, whose OS-drawn option list can't be themed by our CSS — in
// dark mode it comes out white-on-white and unreadable. We swap in the app's
// Radix-based Select so the list is portalled, scrollable, and theme-aware
// (bg-popover / text-popover-foreground) in both light and dark.
function CaptionDropdown({ value, onChange, children }: DropdownProps) {
  const options = React.Children.toArray(
    children,
  ) as React.ReactElement<React.OptionHTMLAttributes<HTMLOptionElement>>[];
  const selected = options.find((o) => String(o.props.value) === String(value));

  const handleChange = (next: string) => {
    onChange?.({
      target: { value: next },
    } as React.ChangeEvent<HTMLSelectElement>);
  };

  return (
    <Select value={value?.toString()} onValueChange={handleChange}>
      <SelectTrigger className="h-8 w-auto gap-1 rounded-md border-0 bg-transparent px-2 py-1 text-sm font-medium shadow-none hover:bg-accent hover:text-accent-foreground focus:ring-1 focus:ring-ring focus:ring-offset-0 data-[state=open]:bg-accent">
        <SelectValue>{selected?.props?.children}</SelectValue>
      </SelectTrigger>
      <SelectContent className="max-h-60">
        {options.map((option) => (
          <SelectItem
            key={option.props.value?.toString()}
            value={option.props.value?.toString() ?? ""}
            disabled={option.props.disabled}
          >
            {option.props.children}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function Calendar({ className, classNames, showOutsideDays = true, ...props }: CalendarProps) {
  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      className={cn("p-3", className)}
      classNames={{
        months: "flex flex-col sm:flex-row space-y-4 sm:space-x-4 sm:space-y-0",
        month: "space-y-4",
        caption: "flex justify-center pt-1 relative items-center",
        caption_label: "flex items-center gap-1 text-sm font-medium",
        // captionLayout="dropdown-buttons" — the month/year selects are
        // rendered by our CaptionDropdown (see components below), so we only
        // lay out their row here.
        caption_dropdowns: "flex items-center justify-center gap-1",
        // react-day-picker's base stylesheet isn't imported, so its
        // visually-hidden helper spans ("May 2012", "Month:", "Year:")
        // leak into the caption. Hide them the way `.rdp-vhidden` would.
        vhidden: "sr-only",
        nav: "space-x-1 flex items-center",
        nav_button: cn(
          buttonVariants({ variant: "outline" }),
          "h-7 w-7 bg-transparent p-0 opacity-50 hover:opacity-100",
        ),
        nav_button_previous: "absolute left-1",
        nav_button_next: "absolute right-1",
        table: "w-full border-collapse space-y-1",
        head_row: "flex",
        head_cell: "text-muted-foreground rounded-md w-9 font-normal text-[0.8rem]",
        row: "flex w-full mt-2",
        cell: "h-9 w-9 text-center text-sm p-0 relative [&:has([aria-selected].day-range-end)]:rounded-r-md [&:has([aria-selected].day-outside)]:bg-accent/50 [&:has([aria-selected])]:bg-accent first:[&:has([aria-selected])]:rounded-l-md last:[&:has([aria-selected])]:rounded-r-md focus-within:relative focus-within:z-20",
        day: cn(buttonVariants({ variant: "ghost" }), "h-9 w-9 p-0 font-normal aria-selected:opacity-100"),
        day_range_end: "day-range-end",
        day_selected:
          "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground focus:bg-primary focus:text-primary-foreground",
        day_today: "bg-accent text-accent-foreground",
        day_outside:
          "day-outside text-muted-foreground opacity-50 aria-selected:bg-accent/50 aria-selected:text-muted-foreground aria-selected:opacity-30",
        day_disabled: "text-muted-foreground opacity-50",
        day_range_middle: "aria-selected:bg-accent aria-selected:text-accent-foreground",
        day_hidden: "invisible",
        ...classNames,
      }}
      components={{
        IconLeft: ({ ..._props }) => <ChevronLeft className="h-4 w-4" />,
        IconRight: ({ ..._props }) => <ChevronRight className="h-4 w-4" />,
        Dropdown: CaptionDropdown,
      }}
      {...props}
    />
  );
}
Calendar.displayName = "Calendar";

export { Calendar };
