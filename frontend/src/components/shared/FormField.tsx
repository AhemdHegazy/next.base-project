import { Label } from '@/components/ui/label'
import { cn } from '@/lib/cn'

interface Props {
  label: string
  error?: string
  required?: boolean
  children: React.ReactNode
  className?: string
}

export default function FormField({ label, error, required, children, className }: Props) {
  return (
    <div className={cn('space-y-1', className)}>
      <Label className={required ? "after:content-['*'] after:text-destructive after:ms-0.5" : ''}>
        {label}
      </Label>
      {children}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  )
}
