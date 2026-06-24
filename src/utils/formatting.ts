/**
 * Safe formatting utilities for numeric values from API responses.
 * 
 * Handles cases where backend may return numbers as strings due to JSON serialization.
 */

/**
 * Format piasters (integer) to Egyptian Pounds currency string.
 * Backend stores money as integer piasters (1 EGP = 100 piasters).
 * 
 * @param piasters - Amount in piasters (integer)
 * @returns Formatted EGP string (e.g., "EGP 1,234.56")
 */
export function formatEgp(piasters: number | null | undefined): string {
  if (piasters === null || piasters === undefined || isNaN(piasters)) {
    return 'EGP 0.00';
  }
  
  const pounds = piasters / 100;
  
  return new Intl.NumberFormat('en-EG', {
    style: 'currency',
    currency: 'EGP',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(pounds);
}

/**
 * Safely formats a rating value to one decimal place.
 * 
 * Handles:
 * - number: converts and formats
 * - string: parses to number then formats
 * - null/undefined: returns fallback (default: 'N/A')
 * - invalid values: returns fallback
 * 
 * @param rating - Rating value (number, string, null, or undefined)
 * @param fallback - Value to return if rating is invalid (default: 'N/A')
 * @returns Formatted rating string or fallback
 */
export function formatRating(
  rating: number | string | null | undefined,
  fallback: string = 'N/A'
): string {
  if (rating === null || rating === undefined) {
    return fallback;
  }

  // Convert to number if string
  const numericRating = typeof rating === 'string' ? Number(rating) : rating;

  // Validate it's a valid number
  if (isNaN(numericRating) || !isFinite(numericRating)) {
    return fallback;
  }

  return numericRating.toFixed(1);
}

/**
 * Safely formats a rating value to one decimal place, with 0.0 as fallback.
 * 
 * @param rating - Rating value (number, string, null, or undefined)
 * @returns Formatted rating string (default: '0.0')
 */
export function formatRatingWithZero(
  rating: number | string | null | undefined
): string {
  return formatRating(rating, '0.0');
}

/**
 * Gets initials from a full name.
 * Returns first character of first name and first character of last name.
 * 
 * Examples:
 * - "John Doe" -> "JD"
 * - "Fatma Ibrahim" -> "FI"
 * - "Mohamed" -> "M" (single name)
 * 
 * @param name - Full name string
 * @returns Initials string (1-2 characters)
 */
export function getInitials(name: string | null | undefined): string {
  if (!name || typeof name !== 'string' || name.trim().length === 0) {
    return 'PR'; // Default: Provider
  }

  const parts = name.trim().split(/\s+/).filter(part => part.length > 0);
  
  if (parts.length === 0) {
    return 'PR';
  }
  
  if (parts.length === 1) {
    // Single name: return first character
    return parts[0].charAt(0).toUpperCase();
  }
  
  // Multiple names: return first char of first name + first char of last name
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
}