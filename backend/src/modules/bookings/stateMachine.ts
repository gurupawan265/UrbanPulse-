import { BookingStatus, Prisma } from '@prisma/client';
import { prisma } from '../../lib/db';
import { notificationService } from '../notifications/service';

// INTERVIEW TALKING POINT: EXPLICIT STATE MACHINE
// How do we model booking state?
// We use a strictly defined transition table. Instead of letting controllers blindly 
// UPDATE the status to whatever they want (which can lead to weird bugs like 
// transitioning from CANCELLED to ACTIVE), we reject illegal transitions with a clear error.
const transitionTable: Record<BookingStatus, BookingStatus[]> = {
  [BookingStatus.PENDING_PAYMENT]: [BookingStatus.PAID, BookingStatus.CANCELLED],
  [BookingStatus.PAID]: [BookingStatus.ACTIVE, BookingStatus.CANCELLED, BookingStatus.REFUNDED],
  [BookingStatus.ACTIVE]: [BookingStatus.COMPLETED],
  [BookingStatus.COMPLETED]: [],
  [BookingStatus.CANCELLED]: [],
  [BookingStatus.REFUNDED]: [],
};

// Note: Typically you'd write the event to an outbox table inside the tx to guarantee delivery,
// but emitting it here is sufficient for this stage.
const emitBookingEvent = async (bookingId: string, event: string, meta?: any) => {
  console.log(`[Event emitted] Booking: ${bookingId} | Event: ${event}`, meta || '');
  
  // We fetch the booking to know who to notify
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { renter: true, listing: { include: { owner: true } } }
  });

  if (!booking) return;

  if (event === 'booking.status_changed_to_paid') {
    // Notify Owner
    await notificationService.createNotification({
      userId: booking.listing.ownerId,
      type: 'BOOKING_PAID',
      payload: { bookingId, message: `Your listing ${booking.listing.title} has been paid for.` }
    });

    // Notify Renter
    await notificationService.createNotification({
      userId: booking.renterId,
      type: 'BOOKING_PAID',
      payload: { bookingId, message: `Your payment for ${booking.listing.title} was successful.` }
    });

    // Optional Email
    await notificationService.sendEmail(
      booking.renter.email,
      'Booking Confirmed!',
      `<h1>Booking Confirmed</h1><p>Your payment for <b>${booking.listing.title}</b> was successful!</p>`
    );
  } else if (event === 'booking.status_changed_to_cancelled') {
    await notificationService.createNotification({
      userId: booking.renterId,
      type: 'BOOKING_CANCELLED',
      payload: { bookingId, message: `Your booking for ${booking.listing.title} was cancelled.` }
    });
  }
};

export class BookingStateMachine {
  /**
   * Validates the transition and executes it inside a transaction to ensure 
   * atomicity. Emits a domain event on success.
   */
  static async transition(bookingId: string, toStatus: BookingStatus, meta?: any) {
    return prisma.$transaction(async (tx) => {
      // 1. Lock the booking row
      const bookings = await tx.$queryRaw<any[]>`
        SELECT status FROM "Booking" WHERE id = ${bookingId} FOR UPDATE
      `;

      if (bookings.length === 0) {
        throw { status: 404, message: 'Booking not found' };
      }

      const currentStatus = bookings[0].status as BookingStatus;

      // 2. Validate transition
      const allowedTransitions = transitionTable[currentStatus] || [];
      if (!allowedTransitions.includes(toStatus)) {
        throw { 
          status: 400, 
          message: `Illegal state transition from ${currentStatus} to ${toStatus}` 
        };
      }

      // 3. Update the row
      const updatedBooking = await tx.booking.update({
        where: { id: bookingId },
        data: { status: toStatus }
      });

      // 4. Emit domain event (after successful state change inside tx guarantees)
      // We don't await this inside the transaction to avoid holding the lock during external calls
      // In a real system, this should be outbox pattern.
      emitBookingEvent(bookingId, `booking.status_changed_to_${toStatus.toLowerCase()}`, meta).catch(err => console.error('Event emit failed:', err));

      return updatedBooking;
    });
  }
}
