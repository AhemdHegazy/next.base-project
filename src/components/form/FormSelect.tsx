import * as React from "react";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export interface FormSelectProps extends React.ComponentProps<"select"> {
  label?: string;
  error?: string | null;
  helperText?: string;
  touched?: boolean;
  showError?: boolean;
  options: Array<{ value: string; label: string }>;
}

/**
 * Standardized select component with error handling
 * 
 * Shows errors directly under the select when:
 * - showError is true (typically after submit or field touched)
 * - error is provided
 */
export const FormSelect = React.forwardRef<HTMLSelectElement, FormSelectProps>(
  ({ className, label, error, helperText, touched = false, showError = false, options, ...props }, ref) => {
    const shouldShowError = showError && error;
    const errorId = React.useId();
    
    return (
      <div className="space-y-2">
        {label && (
          <Label htmlFor={props.id} className={error ? "text-destructive" : ""}>
            {label}
          </Label>
        )}
        <select
          ref={ref}
          className={cn(
            "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-base ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm",
            error && shouldShowError && "border-destructive focus-visible:ring-destructive",
            className
          )}
          aria-invalid={!!shouldShowError}
          aria-describedby={shouldShowError ? errorId : helperText ? `${props.id}-helper` : undefined}
          {...props}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        {shouldShowError && (
          <p id={errorId} className="text-sm font-medium text-destructive">
            {error}
          </p>
        )}
        {helperText && !shouldShowError && (
          <p id={`${props.id}-helper`} className="text-xs text-muted-foreground">
            {helperText}
          </p>
        )}
      </div>
    );
  }
);

FormSelect.displayName = "FormSelect";
