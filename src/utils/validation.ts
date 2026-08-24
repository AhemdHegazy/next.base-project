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

  if (error.code !== 'VALIDATION_ERROR' && error.status !== 422) {
    return {};
  }

  if (!error.details || typeof error.details !== 'object') {
    return {};
  }

  const errors = error.details as Record<string, unknown>;
  const result: Record<string, string> = {};

  for (const [field, messages] of Object.entries(errors)) {
    if (Array.isArray(messages) && typeof messages[0] === 'string' && messages[0].length > 0) {
      result[field] = messages[0];
    } else if (typeof messages === 'string' && messages.length > 0) {
      result[field] = messages;
    }
  }

  return result;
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
