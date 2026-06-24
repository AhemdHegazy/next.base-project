/**
 * Error Handler Utilities
 * 
 * Provides utilities for extracting and displaying API errors to users.
 */

import { LaravelApiError } from '@/integrations/laravel/client';
import { toast } from '@/hooks/use-toast';

/**
 * Extract error message from various error types.
 * 
 * @param error - The error object (LaravelApiError, Error, or unknown)
 * @returns User-friendly error message
 */
export function extractErrorMessage(error: unknown): string {
  if (error instanceof LaravelApiError) {
    // LaravelApiError has a message property
    return error.message || 'An error occurred';
  }
  
  if (error instanceof Error) {
    return error.message || 'An error occurred';
  }
  
  if (typeof error === 'string') {
    return error;
  }
  
  return 'An unexpected error occurred';
}

/**
 * Extract error code from LaravelApiError.
 * 
 * @param error - The error object
 * @returns Error code if available
 */
export function extractErrorCode(error: unknown): string | null {
  if (error instanceof LaravelApiError) {
    return error.code || null;
  }
  
  return null;
}

/**
 * Extract error details from LaravelApiError.
 * 
 * @param error - The error object
 * @returns Error details if available
 */
export function extractErrorDetails(error: unknown): unknown {
  if (error instanceof LaravelApiError) {
    return error.details;
  }
  
  return null;
}

/**
 * Handle API error and show appropriate toast message.
 * 
 * @param error - The error object
 * @param options - Options for error handling
 * @returns Error message that was displayed
 */
export function handleApiError(
  error: unknown,
  options: {
    defaultTitle?: string;
    defaultMessage?: string;
    showToast?: boolean;
  } = {}
): string {
  const {
    defaultTitle = 'Error',
    defaultMessage = 'An error occurred',
    showToast = true,
  } = options;

  const errorMessage = extractErrorMessage(error);
  const errorCode = extractErrorCode(error);
  const errorDetails = extractErrorDetails(error);

  // Determine error title and variant based on error code
  let title = defaultTitle;
  let variant: 'default' | 'destructive' = 'destructive';
  let description = errorMessage;

  // Handle specific error codes
  if (error instanceof LaravelApiError) {
    switch (errorCode) {
      case 'BOOKING_CREATION_FAILED':
        title = 'Booking Failed';
        if (errorMessage.includes('already booked')) {
          title = 'Already Booked';
          variant = 'default';
          description = 'This slot is already booked. Please select another time slot.';
        } else if (errorMessage.includes('fully booked') || errorMessage.includes('sold out')) {
          title = 'Sold Out';
          description = 'This listing is fully booked. Please try another option.';
        } else if (errorMessage.includes('capacity')) {
          title = 'Capacity Exceeded';
          description = 'This listing has reached maximum capacity. Please try another option.';
        } else if (errorMessage.includes('slot')) {
          title = 'Slot Unavailable';
          description = errorMessage;
        }
        break;
      
      case 'VALIDATION_ERROR':
        title = 'Validation Error';
        description = errorMessage || 'Please check your input and try again.';
        break;
      
      case 'UNAUTHORIZED':
      case 'FORBIDDEN':
        title = 'Access Denied';
        description = 'You do not have permission to perform this action.';
        break;
      
      case 'NOT_FOUND':
        title = 'Not Found';
        description = 'The requested resource was not found.';
        break;
      
      case 'NETWORK_ERROR':
        title = 'Network Error';
        description = 'Please check your internet connection and try again.';
        break;
      
      case 'TIMEOUT':
        title = 'Request Timeout';
        description = 'The request took too long. Please try again.';
        break;
      
      case 'OFFLINE_QUEUED':
        title = 'Request Queued';
        variant = 'default';
        description = 'Your request has been queued and will be processed when you are online.';
        break;
      
      default:
        // Use error message as description
        description = errorMessage || defaultMessage;
    }
  } else {
    // Handle common error messages
    const lowerMessage = errorMessage.toLowerCase();
    
    if (lowerMessage.includes('sold out') || lowerMessage.includes('capacity')) {
      title = 'Sold Out';
      description = 'This listing is fully booked. Please try another option.';
    } else if (lowerMessage.includes('already booked') || lowerMessage.includes('duplicate')) {
      title = 'Already Booked';
      variant = 'default';
      description = 'You have already booked this listing.';
    } else if (lowerMessage.includes('slot') && lowerMessage.includes('already')) {
      title = 'Slot Already Booked';
      variant = 'default';
      description = 'This consultation slot is already booked. Please select another time slot.';
    } else {
      description = errorMessage;
    }
  }

  if (showToast) {
    toast({
      title,
      description,
      variant,
    });
  }

  return description;
}

/**
 * Handle booking errors with specific messages.
 * 
 * @param error - The error object
 * @param listingType - Type of listing ('event' or 'consultation')
 * @returns Error message that was displayed
 */
export function handleBookingError(
  error: unknown,
  listingType: 'event' | 'consultation' = 'event'
): string {
  return handleApiError(error, {
    defaultTitle: 'Booking Failed',
    defaultMessage: `Failed to ${listingType === 'event' ? 'book' : 'reserve'} this listing.`,
  });
}
