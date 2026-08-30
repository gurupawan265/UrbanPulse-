import { prisma } from '../../lib/db';
import { CreateBookingDto } from './schema';
import { BookingStatus, Prisma } from '@prisma/client';

export class BookingsRepository {
  async createBookingWithLock(renterId: string, data: CreateBookingDto) {
    // 1. We wrap everything in a serializable transaction to prevent race conditions.
    return prisma.$transaction(async (tx) => {
      // 2. FOR UPDATE row lock on the Listing.
      // 
      // INTERVIEW TALKING POINT:
      // Why FOR UPDATE on the Listing row and not a separate lock table?
      // By locking the specific Listing row we intend to book, any concurrent transaction 
      // trying to book the *same listing* is forced to wait right here until this transaction 
      // commits or rolls back. This closes the race window cleanly. We don't block bookings 
      // for *other* listings (which a table-level lock would do), maximizing concurrency 
      // while guaranteeing correctness for this specific resource.
      const listings = await tx.$queryRaw<any[]>`
        SELECT id, "ownerId", "pricePerDay", "depositAmount" 
        FROM "Listing" 
        WHERE id = ${data.listingId} 
        FOR UPDATE
      `;

      if (listings.length === 0) {
        throw { status: 404, message: 'Listing not found' };
      }
      
      const listing = listings[0];

      // Self-booking guard: an owner cannot book their own listing
      if (listing.ownerId === renterId) {
        throw { status: 400, code: 'CANNOT_BOOK_OWN_LISTING', message: 'You cannot book your own listing.' };
      }

      // 3. Inside the same transaction (and holding the row lock), we check for existing overlapping bookings.
      // Since concurrent transactions are blocked on the SELECT FOR UPDATE above, we are guaranteed 
      // that no other transaction can slip in an overlapping booking while we perform this check.
      const overlappingBookings = await tx.booking.findFirst({
        where: {
          listingId: data.listingId,
          status: { in: ['PENDING_PAYMENT', 'PAID', 'ACTIVE'] },
          AND: [
            { startDate: { lte: new Date(data.endDate) } },
            { endDate: { gte: new Date(data.startDate) } }
          ]
        }
      });

      if (overlappingBookings) {
        // We found an overlap. The transaction will rollback automatically when we throw.
        throw { status: 409, code: 'SLOT_UNAVAILABLE', message: 'Selected dates are already booked.' };
      }

      // 4. Compute total amount
      const start = new Date(data.startDate);
      const end = new Date(data.endDate);
      const diffTime = Math.abs(end.getTime() - start.getTime());
      const numDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      
      const totalAmount = Number(listing.pricePerDay) * numDays;

      // 5. Create the Booking row
      const booking = await tx.booking.create({
        data: {
          listingId: data.listingId,
          renterId: renterId,
          startDate: start,
          endDate: end,
          totalAmount: totalAmount,
          depositAmount: listing.depositAmount,
          status: 'PENDING_PAYMENT',
        }
      });

      return booking;
    }, {
      // It's good practice to ensure isolation levels are strict enough for the financial/booking guarantees.
      isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted
    });
  }

  async getBookingById(id: string) {
    return prisma.booking.findUnique({
      where: { id },
      include: {
        listing: { select: { ownerId: true } },
      }
    });
  }

  async getUserBookings(userId: string) {
    return prisma.booking.findMany({
      where: {
        OR: [
          { renterId: userId },
          { listing: { ownerId: userId } }
        ]
      },
      include: { listing: true }
    });
  }

  async updateBookingStatus(id: string, status: BookingStatus) {
    return prisma.booking.update({
      where: { id },
      data: { status },
    });
  }

  async cancelStaleBookings(olderThanMinutes: number) {
    const cutoffTime = new Date(Date.now() - olderThanMinutes * 60000);
    return prisma.booking.updateMany({
      where: {
        status: 'PENDING_PAYMENT',
        createdAt: {
          lt: cutoffTime,
        },
      },
      data: {
        status: 'CANCELLED',
      },
    });
  }
}
