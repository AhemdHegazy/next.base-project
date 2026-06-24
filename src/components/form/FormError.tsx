import * as React from "react";
import { cn } from "@/lib/utils";

export interface FormErrorProps extends React.HTMLAttributes<HTMLParagraphElement> {
  error?: string | null;
  show?: boolean;
}

/**
 * Standardized error message component
 * 
 * Renders error text when error is provided and show is true
 */
export const FormError = React.forwardRef<HTMLParagraphElement, FormErrorProps>(
  ({ className, error, show = true, ...props }, ref) => {
    if (!show || !error) {
      return null;
    }

    return (
      <p
        ref={ref}
        className={cn("text-sm font-medium text-destructive", className)}
        {...props}
      >
        {error}
      </p>
    );
  }
);

FormError.displayName = "FormError";
