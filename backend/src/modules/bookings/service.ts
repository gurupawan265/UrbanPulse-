import { BookingsRepository } from './repository';
import { CreateBookingDto } from './schema';
import { redis } from '../../lib/redis';

export class BookingsService {
  private repository = new BookingsRepository();

  async createBooking(renterId: string, data: CreateBookingDto) {
    const lockKey = `lock:listing:${data.listingId}`;
    
    // INTERVIEW TALKING POINT: DEFENSE-IN-DEPTH
    // We implement a fast-path optimization/guard using Redis SET NX before hitting Postgres.
    // 
    // Tradeoffs:
    // 1. Performance: If a highly contested listing has multiple simultaneous booking attempts, 
    //    Redis immediately rejects the losers without them ever hitting the DB, saving valuable DB connections and CPU.
    // 2. Correctness: The Redis lock is a "soft" protection. If Redis is down, we could choose to fail open 
    //    and rely on the Postgres `FOR UPDATE` lock, which provides the true, hard correctness guarantee.
    // 
    // This two-layer approach demonstrates both performance optimization at the edge and strong 
    // ACID consistency at the core.

    // Attempt to acquire the Redis lock (expires in 10 seconds to prevent deadlocks if the app crashes)
    let acquiredLock = false;
    try {
      const result = await redis.set(lockKey, 'locked', 'PX', 10000, 'NX');
      if (!result) {
        throw { status: 409, code: 'SLOT_UNAVAILABLE', message: 'Selected dates are already booked.' };
      }
      acquiredLock = true;

      // Now proceed to the strict DB-level lock and transaction
      return await this.repository.createBookingWithLock(renterId, data);
    } finally {
      // Always release the lock so subsequent attempts aren't falsely blocked
      if (acquiredLock) {
        try {
          await redis.del(lockKey);
        } catch (error) {
          console.error('Failed to release Redis lock:', error);
        }
      }
    }
  }

  async getBooking(bookingId: string, userId: string) {
    const booking = await this.repository.getBookingById(bookingId);
    if (!booking) {
      throw { status: 404, message: 'Booking not found' };
    }
    
    // Ownership check: Only renter or owner can view
    if (booking.renterId !== userId && booking.listing.ownerId !== userId) {
      throw { status: 403, message: 'Forbidden' };
    }

    return booking;
  }

  async getUserBookings(userId: string) {
    return this.repository.getUserBookings(userId);
  }
}
