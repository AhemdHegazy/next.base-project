import { LayoutGrid, LayoutList } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface Props {
  view: 'table' | 'grid';
  onChange: (v: 'table' | 'grid') => void;
}

export function ViewToggle({ view, onChange }: Props) {
  return (
    <div className="flex items-center border rounded-lg overflow-hidden">
      <Button
        variant="ghost"
        size="icon"
        className={cn('h-8 w-8 rounded-none', view === 'table' && 'bg-muted')}
        onClick={() => onChange('table')}
        title="عرض جدول"
      >
        <LayoutList className="h-4 w-4" />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className={cn('h-8 w-8 rounded-none', view === 'grid' && 'bg-muted')}
        onClick={() => onChange('grid')}
        title="عرض بطاقات"
      >
        <LayoutGrid className="h-4 w-4" />
      </Button>
    </div>
  );
}
