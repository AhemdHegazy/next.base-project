import * as React from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export interface ColorPickerProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  value?: string;
  onChange?: (value: string) => void;
}

const ColorPicker = React.forwardRef<HTMLInputElement, ColorPickerProps>(
  ({ className, value, onChange, ...props }, ref) => {
    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const newValue = e.target.value;
      if (onChange) {
        onChange(newValue);
      }
    };

    return (
      <div className="flex items-center gap-2">
        <div className="relative">
          <input
            type="color"
            value={value || '#000000'}
            onChange={handleChange}
            className="h-10 w-16 cursor-pointer rounded border border-input bg-background"
            ref={ref}
            {...props}
          />
        </div>
        <Input
          type="text"
          value={value || ''}
          onChange={handleChange}
          placeholder="#FF9800"
          className={cn("flex-1 font-mono", className)}
          pattern="^#[0-9A-Fa-f]{6}$"
        />
      </div>
    );
  }
);
ColorPicker.displayName = "ColorPicker";

export { ColorPicker };
