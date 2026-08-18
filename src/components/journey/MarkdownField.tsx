import { useState } from 'react';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { MarkdownContent } from '@/components/journey/MarkdownContent';
import { cn } from '@/lib/utils';

interface Props {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  rows?: number;
  className?: string;
}

export function MarkdownField({
  value,
  onChange,
  disabled,
  placeholder,
  rows = 10,
  className,
}: Props) {
  const [tab, setTab] = useState<'write' | 'preview'>('write');

  if (disabled) {
    return (
      <div className={cn('rounded-xl border bg-muted/20 p-4', className)}>
        <MarkdownContent content={value} />
      </div>
    );
  }

  return (
    <Tabs value={tab} onValueChange={(v) => setTab(v as 'write' | 'preview')} dir="rtl" className={className}>
      <TabsList className="grid w-full grid-cols-2 max-w-xs">
        <TabsTrigger value="write">كتابة</TabsTrigger>
        <TabsTrigger value="preview">معاينة</TabsTrigger>
      </TabsList>
      <TabsContent value="write" className="mt-3">
        <Textarea
          rows={rows}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="resize-y min-h-[200px] font-mono text-sm leading-relaxed"
        />
        <p className="text-xs text-muted-foreground pt-2mt-2">
          يمكنك استخدام **نص عريض**، *مائل*، قوائم، وعناوين بصيغة Markdown.
        </p>
      </TabsContent>
      <TabsContent value="preview" className="mt-3">
        <div className="rounded-xl border bg-muted/20 p-4 min-h-[200px]">
          <MarkdownContent content={value || '_لا يوجد محتوى للمعاينة بعد._'} />
        </div>
      </TabsContent>
    </Tabs>
  );
}
