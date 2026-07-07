import ReactMarkdown from 'react-markdown';
import { cn } from '@/lib/utils';

interface Props {
  content: string;
  className?: string;
}

export function MarkdownContent({ content, className }: Props) {
  if (!content.trim()) {
    return <p className="text-sm text-muted-foreground italic">لا يوجد محتوى</p>;
  }

  return (
    <div
      dir="rtl"
      className={cn(
        'text-sm leading-relaxed space-y-2',
        '[&_h1]:text-xl [&_h1]:font-bold [&_h2]:text-lg [&_h2]:font-semibold',
        '[&_h3]:text-base [&_h3]:font-semibold [&_p]:text-foreground',
        '[&_ul]:list-disc [&_ul]:mr-5 [&_ol]:list-decimal [&_ol]:mr-5',
        '[&_li]:my-0.5 [&_strong]:font-semibold [&_em]:italic',
        '[&_blockquote]:border-r-4 [&_blockquote]:border-primary/30 [&_blockquote]:pr-3 [&_blockquote]:text-muted-foreground',
        className,
      )}
    >
      <ReactMarkdown>{content}</ReactMarkdown>
    </div>
  );
}
