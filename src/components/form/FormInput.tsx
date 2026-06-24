import * as React from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export interface FormInputProps extends React.ComponentProps<"input"> {
  label?: string;
  error?: string | null;
  helperText?: string;
  touched?: boolean;
  showError?: boolean;
}

/**
 * Standardized form input component with error handling
 * 
 * Shows errors directly under the input when:
 * - showError is true (typically after submit or field touched)
 * - error is provided
 */
export const FormInput = React.forwardRef<HTMLInputElement, FormInputProps>(
  ({ className, label, error, helperText, touched = false, showError = false, ...props }, ref) => {
    const shouldShowError = showError && error;
    const errorId = React.useId();
    
    return (
      <div className="space-y-2">
        {label && (
          <Label htmlFor={props.id} className={error ? "text-destructive" : ""}>
            {label}
          </Label>
        )}
        <Input
          ref={ref}
          className={cn(
            error && shouldShowError && "border-destructive focus-visible:ring-destructive",
            className
          )}
          aria-invalid={!!shouldShowError}
          aria-describedby={shouldShowError ? errorId : helperText ? `${props.id}-helper` : undefined}
          {...props}
        />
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

FormInput.displayName = "FormInput";
