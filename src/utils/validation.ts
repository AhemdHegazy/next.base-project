/**
 * Validation error utilities
 * 
 * Handles extraction of validation errors from LaravelApiError
 * for display in forms.
 */

import { LaravelApiError } from '@/integrations/laravel/client';

/**
 * Extract validation errors from a LaravelApiError
 * 
 * @param error - The error object (LaravelApiError or unknown)
 * @returns Record of field names to error messages (first error per field)
 */
export function extractValidationErrors(error: unknown): Record<string, string> {
  if (!(error instanceof LaravelApiError)) {
    return {};
  }

  // Validation errors are stored in details when status is 422
  if (error.status === 422 && error.details) {
    const errors = error.details as Record<string, string[]>;
    const result: Record<string, string> = {};
    
    // Extract first error message per field
    for (const [field, messages] of Object.entries(errors)) {
      if (Array.isArray(messages) && messages.length > 0) {
        result[field] = messages[0];
      }
    }
    
    return result;
  }

  return {};
}

/**
 * Get a single field error from validation errors
 * 
 * @param errors - Validation errors object
 * @param field - Field name
 * @returns First error message for the field, or null
 */
export function getFieldError(errors: Record<string, string>, field: string): string | null {
  return errors[field] || null;
}
