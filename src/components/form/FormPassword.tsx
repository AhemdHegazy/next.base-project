import * as React from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";

export interface FormPasswordProps extends Omit<React.ComponentProps<"input">, "type"> {
  label?: string;
  error?: string | null;
  helperText?: string;
  touched?: boolean;
  showError?: boolean;
}

/**
 * Standardized password input component with error handling
 * 
 * Shows errors directly under the input when:
 * - showError is true (typically after submit or field touched)
 * - error is provided
 */
export const FormPassword = React.forwardRef<HTMLInputElement, FormPasswordProps>(
  ({ className, label, error, helperText, touched = false, showError = false, ...props }, ref) => {
    const [showPassword, setShowPassword] = React.useState(false);
    const shouldShowError = showError && error;
    const errorId = React.useId();
    const inputRef = React.useRef<HTMLInputElement>(null);
    
    // Combine refs
    React.useImperativeHandle(ref, () => inputRef.current as HTMLInputElement);
    
    return (
      <div className="space-y-2">
        {label && (
          <Label htmlFor={props.id} className={error ? "text-destructive" : ""}>
            {label}
          </Label>
        )}
        <div className="relative">
          <Input
            ref={inputRef}
            type={showPassword ? "text" : "password"}
            className={cn(
              error && shouldShowError && "border-destructive focus-visible:ring-destructive",
              "pr-10",
              className
            )}
            aria-invalid={!!shouldShowError}
            aria-describedby={shouldShowError ? errorId : helperText ? `${props.id}-helper` : undefined}
            {...props}
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground focus:outline-none"
            tabIndex={-1}
          >
            {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
          </button>
        </div>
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

FormPassword.displayName = "FormPassword";
