# Multi-Step Booking Flow & Booking Details Updates

## Overview
Implement a multi-step booking flow with modals (Select Ticket → Confirm Booking → Payment) before calling the booking API. Update Booking Success page to show QR code and reservation code. Also update Booking Details page with QR code display, cancel functionality, and Help page with working policy links.

## User Requirements

### Booking Flow:
1. Click "Book now" → Don't send API request immediately
2. Show "Select Ticket" modal (Step 1) with ticket types and event details
3. Click "Continue" → Show "Confirm booking" modal (Step 2) with checkbox for terms agreement
4. Click "Continue" → Show "Payment" modal (Step 3) OR skip if no payment required (consultations)
5. Click "Pay" or "Confirm Reservation" → Send booking API request → Redirect to `/booking-success` with QR code and reservation code

### Booking Details Page:
- Display QR code image from `booking.qr_code_data` URL
- Show ticket code (`booking.checkin_code`)
- Improve payment details section
- Add cancel booking functionality with confirmation dialog
- Get Help button navigates to `/help`

### Help Page:
- Update policy links to navigate to `/terms` and `/privacy`
- Ensure search filters FAQs and policies

## Files to Create/Update

### 1. Create Booking Flow Modal Components

#### `src/components/bookings/SelectTicketModal.tsx` (NEW)
- Modal dialog component
- Displays ticket types (start with single "General Admission" ticket)
- Shows ticket price with discount badge
- Shows event details (Date, Location)
- "Continue" button to proceed to confirm step
- "X" close button

#### `src/components/bookings/ConfirmBookingModal.tsx` (NEW)
- Modal dialog component
- Shows booking summary (Event/Consultation name, Total amount)
- Checkbox: "I agree to the cancellation policy and terms"
- "Back" button to return to Select Ticket
- "Continue" button (disabled until checkbox checked) to proceed to payment

#### `src/components/bookings/PaymentModal.tsx` (NEW)
- Modal dialog component
- Shows total amount to pay
- "Back" button to return to Confirm Booking
- "Pay {amount}" button to complete booking (calls API)
- For consultations with "No payment required now": Skip this modal entirely

### 2. Update Single Listing Page (`src/pages/SingleListingPage.tsx`)

#### Changes:
- Replace direct `handleBook` API call with modal flow
- Add state to track current booking step (null, 'select-ticket', 'confirm', 'payment')
- Import and render booking modals
- Pass listing data and selected occurrence/slot to modals
- Only call `createBooking` API on final step (Pay/Confirm Reservation)
- After successful booking, redirect to `/booking-success` with booking data

#### Key Updates:
```tsx
const [bookingStep, setBookingStep] = useState<'select-ticket' | 'confirm' | 'payment' | null>(null);
const [selectedOccurrence, setSelectedOccurrence] = useState<...>();
const [selectedSlot, setSelectedSlot] = useState<...>();
const [agreedToTerms, setAgreedToTerms] = useState(false);

// handleBook now just opens Select Ticket modal
const handleBook = () => {
  if (!user) {
    navigate(`/auth?redirect=/${type}/${id}`);
    return;
  }
  setBookingStep('select-ticket');
};

// New function to handle final booking
const handleConfirmBooking = async () => {
  // Get occurrence_id or consultation_slot_id
  // Call createBooking API
  // On success: navigate to /booking-success with booking data
};
```

### 3. Update Booking Success Page (`src/pages/BookingSuccess.tsx`)

#### Changes:
- Accept booking data from navigation state (from booking API response)
- Display QR code image using `booking.qr_code_data` URL
- Display reservation/check-in code using `booking.checkin_code`
- Show event/consultation details from booking data
- Handle case where booking data is not available (redirect or show error)

#### Key Updates:
```tsx
// Get booking from location.state
const { booking } = location.state || {};

// Display QR code from booking.qr_code_data
<img src={booking.qr_code_data} alt="QR Code" />

// Display ticket code from booking.checkin_code
<p>{booking.checkin_code}</p>
```

### 4. Update Booking Details Page (`src/pages/BookingDetails.tsx`)

#### Changes:
- **QR Code Display**: Update to show actual QR code image from `booking.qr_code_data` URL (not just icon)
  - Use `<img>` tag with `booking.qr_code_data` URL
  - Show "Show this at check-in" heading
  - Display "Ticket code" label with `booking.checkin_code`
- **Cancel Booking**: Implement cancel functionality
  - Import `useCancelBooking` hook
  - Add AlertDialog for confirmation
  - Check 3-day restriction (calculate days until booking date)
  - Show loading state during cancellation
  - Navigate back to `/bookings` after success
- **Get Help Button**: Verify it links to `/help`

### 5. Update Help Page (`src/pages/Help.tsx`)

#### Changes:
- **Policy Links**: Replace buttons with proper navigation using `Link` component
  - "Refund & Cancellation Policy" → `/terms#refund` or `/terms`
  - "Terms of Service" → `/terms`
  - "Privacy Policy" → `/privacy`
- **Search Enhancement**: Extend search to filter policies section as well (if search query matches policy names)

### 6. Add Checkbox Component (if not exists)

- Verify `src/components/ui/checkbox.tsx` exists
- If not, create it following shadcn/ui pattern

## Implementation Details

### Booking Flow State Management:

```tsx
// In SingleListingPage.tsx
interface BookingFlowState {
  step: 'select-ticket' | 'confirm' | 'payment' | null;
  selectedOccurrence?: Occurrence;
  selectedSlot?: ConsultationSlot;
  agreedToTerms: boolean;
  paymentMethod?: string;
}
```

### Modal Flow Logic:

1. **Select Ticket Modal**:
   - For events: Show available occurrences (user selects one)
   - For consultations: Show available slots (user selects one)
   - Calculate price based on selection
   - On "Continue": Validate selection → Set step to 'confirm'

2. **Confirm Booking Modal**:
   - Show booking summary (title, date, time, location, total)
   - Require checkbox to be checked
   - On "Continue": If payment required → Set step to 'payment', else → Call API
   - For consultations: Check if payment required (if price > 0 or payment_method is set)

3. **Payment Modal**:
   - Show total amount
   - Show payment method options (if applicable)
   - On "Pay": Call `createBooking` API → Navigate to success page

### Payment Logic:

```tsx
const requiresPayment = () => {
  if (type === 'consultation') {
    // Consultations: Check if payment is required
    // If price is 0 or payment_method is 'on_site', skip payment
    return listing.price > 0 && listing.payment_method !== 'on_site';
  }
  // Events: Always require payment
  return true;
};
```

### Booking Success Data Flow:

```tsx
// After successful booking API call:
const booking = await createBooking(...);

navigate('/booking-success', {
  state: {
    booking: {
      id: booking.id,
      qr_code_data: booking.qr_code_data,
      checkin_code: booking.checkin_code,
      status: booking.status,
      booking_date: booking.booking_date,
      booking_time: booking.booking_time,
      // ... other booking data
    },
    listing: {
      title: listing.title,
      type: listing.type,
      // ... other listing data
    }
  }
});
```

## Dependencies

- `src/hooks/useBookings.ts` - `useCreateBooking` hook
- `src/services/bookingsGateway.ts` - `createBooking` function
- `src/components/ui/dialog` - For modals
- `src/components/ui/checkbox` - For terms agreement
- `src/components/ui/alert-dialog` - For cancel confirmation
- React Router `Link` component for navigation

## Testing Checklist

### Booking Flow:
- [ ] Click "Book now" opens Select Ticket modal (no API call)
- [ ] Select Ticket modal shows correct ticket type and price
- [ ] Select Ticket modal shows event details (date, location)
- [ ] Click "Continue" from Select Ticket opens Confirm Booking modal
- [ ] Confirm Booking modal shows booking summary
- [ ] Checkbox must be checked to enable Continue button
- [ ] Click "Continue" from Confirm Booking opens Payment modal (for events)
- [ ] Click "Continue" from Confirm Booking skips Payment for consultations (if no payment)
- [ ] Payment modal shows correct total amount
- [ ] Click "Pay" calls booking API
- [ ] After successful booking, redirects to `/booking-success` with booking data
- [ ] Booking Success page shows QR code image
- [ ] Booking Success page shows reservation/check-in code

### Booking Details:
- [ ] QR code image displays from `qr_code_data` URL
- [ ] Ticket code displays correctly
- [ ] Cancel booking button works with confirmation
- [ ] Cancel booking respects 3-day restriction
- [ ] Get Help button navigates to `/help`

### Help Page:
- [ ] Policy links navigate to correct pages (`/terms`, `/privacy`)
- [ ] Search filters FAQs correctly
- [ ] Search filters policies section (if implemented)
