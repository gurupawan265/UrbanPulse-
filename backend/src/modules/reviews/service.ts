import { ReviewsRepository } from './repository';
import { BookingsRepository } from '../bookings/repository';
import { CreateReviewDto } from './schema';
import { notificationService } from '../notifications/service';

export class ReviewsService {
  private repository = new ReviewsRepository();
  private bookingsRepo = new BookingsRepository();

  async createReview(bookingId: string, reviewerId: string, data: CreateReviewDto) {
    const booking = await this.bookingsRepo.getBookingById(bookingId);
    
    if (!booking) {
      throw { status: 404, message: 'Booking not found' };
    }

    if (booking.status !== 'COMPLETED') {
      throw { status: 400, message: 'Reviews can only be left for COMPLETED bookings' };
    }

    // Determine the reviewee based on who is leaving the review
    let revieweeId: string;
    
    if (booking.renterId === reviewerId) {
      // Renter is reviewing the Owner
      revieweeId = booking.listing.ownerId;
    } else if (booking.listing.ownerId === reviewerId) {
      // Owner is reviewing the Renter
      revieweeId = booking.renterId;
    } else {
      throw { status: 403, message: 'You must be a participant in this booking to leave a review' };
    }

    try {
      const review = await this.repository.createReviewAndRecomputeRating(
        bookingId,
        reviewerId,
        revieweeId,
        data
      );

      // Trigger a notification to the reviewee
      await notificationService.createNotification({
        userId: revieweeId,
        type: 'NEW_REVIEW',
        payload: {
          bookingId,
          rating: data.rating,
          message: 'You received a new review!'
        }
      });

      return review;
    } catch (error: any) {
      // Prisma unique constraint violation code for @@unique
      if (error.code === 'P2002') {
        throw { status: 409, message: 'You have already left a review for this booking' };
      }
      throw error;
    }
  }

  async getReviewsForListing(listingId: string, limit: number, offset: number) {
    // Simply fetch all reviews associated with this listing's bookings.
    // In a two-sided marketplace, we specifically want reviews about the *owner* 
    // for this listing, so we could filter by revieweeId = ownerId, but returning all 
    // reviews related to the listing (both sides) is also common. Let's return reviews 
    // where the listing's bookings are targeted.
    return this.repository.getReviewsForListingAccurate(listingId, limit, offset);
  }

  async getReviewsForUser(userId: string, limit: number, offset: number) {
    return this.repository.getReviewsForUser(userId, limit, offset);
  }
}
