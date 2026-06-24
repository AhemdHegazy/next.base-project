import * as React from 'react';
import { Input } from '@/components/ui/input';

interface CurrencyInputProps
  extends Omit<React.ComponentProps<'input'>, 'value' | 'onChange' | 'type'> {
  /** Numeric string (e.g. "4700000" or "4700000.50"). Empty string when blank. */
  value: string;
  onChange: (value: string) => void;
  /** Currency symbol prefix shown inside the input (default: "EGP"). */
  symbol?: string;
}

const groupFormatter = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 2,
});

function formatForDisplay(raw: string): string {
  if (!raw) return '';

  const [intPart, decPart] = raw.split('.');
  const intNum = Number(intPart);
  if (!Number.isFinite(intNum)) return '';

  const grouped = groupFormatter.format(intNum);
  if (decPart === undefined) return grouped;
  return `${grouped}.${decPart.slice(0, 2)}`;
}

function sanitizeInput(input: string): string {
  const stripped = input.replace(/[^\d.]/g, '');
  const firstDot = stripped.indexOf('.');
  if (firstDot === -1) return stripped;
  const before = stripped.slice(0, firstDot);
  const after = stripped.slice(firstDot + 1).replace(/\./g, '');
  return `${before}.${after.slice(0, 2)}`;
}

export const CurrencyInput = React.forwardRef<HTMLInputElement, CurrencyInputProps>(
  ({ value, onChange, symbol = 'EGP', className, ...props }, ref) => {
    return (
      <div className="relative">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground pointer-events-none">
          {symbol}
        </span>
        <Input
          {...props}
          ref={ref}
          inputMode="decimal"
          value={formatForDisplay(value)}
          onChange={(e) => onChange(sanitizeInput(e.target.value))}
          className={`pl-12 ${className ?? ''}`}
        />
      </div>
    );
  },
);
CurrencyInput.displayName = 'CurrencyInput';
