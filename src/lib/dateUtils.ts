import { format, isValid } from 'date-fns';
import { EventListing, ConsultationListing } from '@/types';

/**
 * Returns a user-friendly date display for events based on their schedule type
 */
export function getEventDateDisplay(event: EventListing): string {
  // Single date event
  if (event.scheduleType === 'single' && event.date) {
    const date = new Date(event.date);
    if (isValid(date)) {
      return format(date, 'MMM d');
    }
  }

  // Recurring event with multiple time slots
  if (event.scheduleType === 'recurring' && event.timeSlots?.length) {
    const availableCount = event.timeSlots.filter(s => s.isAvailable).length;
    if (availableCount > 1) {
      return `${availableCount} sessions`;
    } else if (availableCount === 1) {
      const slot = event.timeSlots.find(s => s.isAvailable);
      if (slot?.date) {
        const date = new Date(slot.date);
        if (isValid(date)) {
          return format(date, 'MMM d');
        }
      }
    }
  }

  // Date range event
  if (event.scheduleType === 'date_range' && event.startDate && event.endDate) {
    const start = new Date(event.startDate);
    const end = new Date(event.endDate);
    if (isValid(start) && isValid(end)) {
      return `${format(start, 'MMM d')} - ${format(end, 'MMM d')}`;
    }
  }

  // Fallback: try to use any available date field
  if (event.date) {
    const date = new Date(event.date);
    if (isValid(date)) {
      return format(date, 'MMM d');
    }
  }

  if (event.startDate) {
    const date = new Date(event.startDate);
    if (isValid(date)) {
      return format(date, 'MMM d');
    }
  }

  return 'Flexible dates';
}

/**
 * Returns a user-friendly date display for consultations
 */
export function getConsultationDateDisplay(consultation: ConsultationListing): string {
  // Check for available slots
  if (consultation.availableSlots?.length) {
    const availableCount = consultation.availableSlots.filter(s => s.isAvailable).length;
    if (availableCount > 3) {
      return `${availableCount}+ times`;
    } else if (availableCount > 0) {
      // Show first available date
      const firstSlot = consultation.availableSlots.find(s => s.isAvailable);
      if (firstSlot?.date) {
        const date = new Date(firstSlot.date);
        if (isValid(date)) {
          return format(date, 'MMM d');
        }
      }
    }
  }

  return 'Book anytime';
}

/**
 * Generic listing date display for mixed event/consultation cards
 */
export function getListingDateDisplay(listing: { 
  type?: 'event' | 'consultation';
  start_date?: string | null;
  schedule_type?: string | null;
  availability_slots?: unknown;
}): string {
  // For events with a start date
  if (listing.start_date) {
    const date = new Date(listing.start_date);
    if (isValid(date)) {
      return format(date, 'MMM d');
    }
  }

  // For recurring schedules
  if (listing.schedule_type === 'recurring') {
    return 'Multiple sessions';
  }

  // For consultations with availability slots
  if (listing.type === 'consultation' && Array.isArray(listing.availability_slots) && listing.availability_slots.length > 0) {
    return 'Flexible times';
  }

  return listing.type === 'consultation' ? 'Book anytime' : 'See schedule';
}
