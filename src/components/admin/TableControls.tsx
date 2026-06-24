import { Calendar, ChevronDown, Settings2, Download, ArrowUpDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuCheckboxItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Calendar as CalendarComponent } from '@/components/ui/calendar';
import { DateRange } from 'react-day-picker';
import { type DateFilterPreset, type ColumnConfig } from '@/hooks/useAdminTable';

interface DateFilterDropdownProps {
  value: DateFilterPreset;
  onChange: (preset: DateFilterPreset) => void;
  range?: DateRange;
  onRangeChange: (range: DateRange | undefined) => void;
  label: string;
}

export function DateFilterDropdown({ 
  value, 
  onChange, 
  range, 
  onRangeChange, 
  label 
}: DateFilterDropdownProps) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2">
          <Calendar className="h-3.5 w-3.5" />
          {label}
          {value !== 'all' && (
            <Badge variant="secondary" className="ml-1 text-xs">
              {value === 'last_week' ? '7d' : value === 'last_month' ? '30d' : 'Custom'}
            </Badge>
          )}
          <ChevronDown className="h-3 w-3" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <div className="p-2 space-y-1 border-b">
          <Button 
            variant={value === 'all' ? 'secondary' : 'ghost'} 
            size="sm" 
            className="w-full justify-start"
            onClick={() => { onChange('all'); onRangeChange(undefined); }}
          >
            All Time
          </Button>
          <Button 
            variant={value === 'last_week' ? 'secondary' : 'ghost'} 
            size="sm" 
            className="w-full justify-start"
            onClick={() => { onChange('last_week'); onRangeChange(undefined); }}
          >
            Last 7 Days
          </Button>
          <Button 
            variant={value === 'last_month' ? 'secondary' : 'ghost'} 
            size="sm" 
            className="w-full justify-start"
            onClick={() => { onChange('last_month'); onRangeChange(undefined); }}
          >
            Last 30 Days
          </Button>
          <Button 
            variant={value === 'custom' ? 'secondary' : 'ghost'} 
            size="sm" 
            className="w-full justify-start"
            onClick={() => onChange('custom')}
          >
            Custom Range
          </Button>
        </div>
        {value === 'custom' && (
          <div className="p-2">
            <CalendarComponent
              mode="range"
              selected={range}
              onSelect={onRangeChange}
              numberOfMonths={1}
            />
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

interface ColumnToggleProps<K extends string> {
  columns: ColumnConfig<K>[];
  visibleColumns: Set<K>;
  onToggle: (key: K) => void;
}

export function ColumnToggle<K extends string>({ 
  columns, 
  visibleColumns, 
  onToggle 
}: ColumnToggleProps<K>) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2">
          <Settings2 className="h-4 w-4" />
          Columns
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuLabel>Toggle Columns</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {columns.map(column => (
          <DropdownMenuCheckboxItem
            key={column.key}
            checked={visibleColumns.has(column.key)}
            onCheckedChange={() => onToggle(column.key)}
            disabled={column.fixed}
          >
            <span className="flex items-center gap-2">
              {column.label}
              {column.fixed && <Badge variant="outline" className="text-[10px] px-1">Fixed</Badge>}
            </span>
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

interface ExportButtonProps {
  onClick: () => void;
  selectedCount?: number;
}

export function ExportButton({ onClick, selectedCount = 0 }: ExportButtonProps) {
  return (
    <Button variant="outline" size="sm" onClick={onClick} className="gap-2">
      <Download className="h-4 w-4" />
      Export CSV
      {selectedCount > 0 && <Badge variant="secondary">{selectedCount}</Badge>}
    </Button>
  );
}

interface SortableHeaderProps {
  label: string;
  onClick: () => void;
}

export function SortableHeader({ label, onClick }: SortableHeaderProps) {
  return (
    <button 
      className="flex items-center gap-1 hover:text-foreground"
      onClick={onClick}
    >
      {label}
      <ArrowUpDown className="h-3 w-3" />
    </button>
  );
}
