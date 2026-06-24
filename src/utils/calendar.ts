/**
 * Calendar Utilities
 * 
 * Provides functionality to add booking events to various calendar systems.
 * Primary: Google Calendar (web)
 * Fallback: ICS file download (Apple Calendar, Outlook)
 */

export interface CalendarEvent {
  title: string;
  description: string;
  startDateTime: Date;
  endDateTime: Date;
  location: string;
  timezone?: string;
}

/**
 * Get user's local timezone, with fallback to Africa/Cairo.
 */
export function getUserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Cairo';
  } catch {
    return 'Africa/Cairo';
  }
}

/**
 * Convert a date/time to UTC format for Google Calendar (YYYYMMDDTHHmmssZ).
 */
function formatDateForGoogleCalendar(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  const hours = String(date.getUTCHours()).padStart(2, '0');
  const minutes = String(date.getUTCMinutes()).padStart(2, '0');
  const seconds = String(date.getUTCSeconds()).padStart(2, '0');
  
  return `${year}${month}${day}T${hours}${minutes}${seconds}Z`;
}

/**
 * Escape special characters for URL encoding.
 */
function encodeURIComponentSafe(text: string): string {
  return encodeURIComponent(text)
    .replace(/'/g, "%27")
    .replace(/"/g, "%22");
}

/**
 * Generate Google Calendar URL for event creation.
 */
export function generateGoogleCalendarUrl(event: CalendarEvent): string {
  const baseUrl = 'https://calendar.google.com/calendar/render?action=TEMPLATE';
  
  const params = new URLSearchParams({
    text: event.title,
    details: event.description,
    dates: `${formatDateForGoogleCalendar(event.startDateTime)}/${formatDateForGoogleCalendar(event.endDateTime)}`,
    location: event.location,
  });
  
  if (event.timezone) {
    params.append('ctz', event.timezone);
  }
  
  return `${baseUrl}&${params.toString()}`;
}

/**
 * Generate ICS file content (RFC 5545 format).
 */
export function generateICSFile(event: CalendarEvent): string {
  // Generate unique ID for the event
  const uid = `booking-${Date.now()}-${Math.random().toString(36).substring(2, 9)}@Rigid ERP.app`;
  
  // Format date/time for ICS (YYYYMMDDTHHmmss)
  function formatDateForICS(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    const seconds = String(date.getSeconds()).padStart(2, '0');
    
    return `${year}${month}${day}T${hours}${minutes}${seconds}`;
  }
  
  // Escape special characters for ICS
  function escapeICS(text: string): string {
    return text
      .replace(/\\/g, '\\\\')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,')
      .replace(/\n/g, '\\n');
  }
  
  const now = new Date();
  const timezone = event.timezone || getUserTimezone();
  
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Rigid ERP//Booking Calendar//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${formatDateForICS(now)}`,
    `DTSTART;TZID=${timezone}:${formatDateForICS(event.startDateTime)}`,
    `DTEND;TZID=${timezone}:${formatDateForICS(event.endDateTime)}`,
    `SUMMARY:${escapeICS(event.title)}`,
    `DESCRIPTION:${escapeICS(event.description)}`,
    `LOCATION:${escapeICS(event.location)}`,
    'STATUS:CONFIRMED',
    'SEQUENCE:0',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
  
  return ics;
}

/**
 * Download ICS file.
 */
export function downloadICSFile(event: CalendarEvent, filename: string = 'booking.ics'): void {
  const icsContent = generateICSFile(event);
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  
  // Clean up
  URL.revokeObjectURL(url);
}

/**
 * Add event to calendar (tries Google Calendar first, falls back to ICS download).
 */
export function addToCalendar(event: CalendarEvent): void {
  // Try Google Calendar first
  try {
    const googleUrl = generateGoogleCalendarUrl(event);
    window.open(googleUrl, '_blank');
  } catch (error) {
    console.error('Failed to open Google Calendar:', error);
    // Fallback to ICS download
    downloadICSFile(event);
  }
}

/**
 * Build calendar event from booking data.
 */
export function buildCalendarEvent(data: {
  listing: {
    title: string;
    type: string;
    format: string;
    venue_name?: string | null;
    venue_address?: string | null;
    online_link?: string | null;
    duration_minutes?: number | null;
    start_time?: string | null;
    end_time?: string | null;
    provider?: {
      display_name?: string;
    } | null;
  };
  booking: {
    booking_date: string;
    booking_time?: string | null;
    checkin_code?: string | null;
    check_in_code?: string | null;
  };
  type: string;
}): CalendarEvent {
  const { listing, booking, type } = data;
  
  // Build title
  const title = listing.title;
  
  // Build description
  const bookingType = type === 'event' ? 'Event' : 'Consultation';
  const providerName = listing.provider?.display_name || 'Provider';
  const bookingCode = booking.checkin_code || booking.check_in_code || 'N/A';
  
  let description = `${bookingType}: ${listing.title}\n\n`;
  description += `Provider: ${providerName}\n`;
  description += `Booking Code: ${bookingCode}\n`;
  
  if (listing.type) {
    description += `Type: ${listing.type}\n`;
  }
  
  // Get timezone first
  const timezone = getUserTimezone();
  
  // Build start datetime
  // Parse booking_date and booking_time in local timezone
  const bookingDate = booking.booking_date; // Format: YYYY-MM-DD
  const bookingTime = booking.booking_time || listing.start_time || '10:00'; // Format: HH:MM
  
  // Create date in local timezone (not UTC)
  const [hours, minutes] = bookingTime.split(':').map(Number);
  const startDateTime = new Date(`${bookingDate}T${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:00`);
  
  // Validate the date
  if (isNaN(startDateTime.getTime())) {
    throw new Error('Invalid booking date/time');
  }
  
  // Build end datetime
  let endDateTime: Date;
  
  if (listing.end_time) {
    // Use end_time if available
    const [endHours, endMinutes] = listing.end_time.split(':').map(Number);
    endDateTime = new Date(`${bookingDate}T${String(endHours).padStart(2, '0')}:${String(endMinutes).padStart(2, '0')}:00`);
    
    // Validate end date
    if (isNaN(endDateTime.getTime())) {
      throw new Error('Invalid end time');
    }
    
    // Ensure end is after start
    if (endDateTime <= startDateTime) {
      // If end is before or equal to start, add 1 hour to start
      endDateTime = new Date(startDateTime);
      endDateTime.setHours(endDateTime.getHours() + 1);
    }
  } else if (listing.duration_minutes) {
    // Calculate from duration
    endDateTime = new Date(startDateTime);
    endDateTime.setMinutes(endDateTime.getMinutes() + listing.duration_minutes);
  } else {
    // Default to 1 hour if no duration specified
    endDateTime = new Date(startDateTime);
    endDateTime.setHours(endDateTime.getHours() + 1);
  }
  
  // Build location
  let location: string;
  
  if (listing.format === 'online') {
    location = listing.online_link || 'Online';
    if (listing.online_link) {
      description += `\nOnline Link: ${listing.online_link}\n`;
    }
  } else if (listing.venue_address) {
    location = listing.venue_address;
    if (listing.venue_name) {
      location = `${listing.venue_name}, ${location}`;
    }
  } else if (listing.venue_name) {
    location = listing.venue_name;
  } else {
    location = 'Location TBD';
  }
  
  return {
    title,
    description,
    startDateTime,
    endDateTime,
    location,
    timezone,
  };
}
