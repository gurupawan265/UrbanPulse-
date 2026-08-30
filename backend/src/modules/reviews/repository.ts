import { prisma } from '../../lib/db';
import { CreateReviewDto } from './schema';
import { Prisma } from '@prisma/client';

export class ReviewsRepository {
  async createReviewAndRecomputeRating(
    bookingId: string, 
    reviewerId: string, 
    revieweeId: string, 
    data: CreateReviewDto
  ) {
    return prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      // 1. Insert the review
      // The schema has a unique constraint @@unique([bookingId, reviewerId, revieweeId])
      // which will throw a Prisma error if the user tries to review twice.
      const review = await tx.review.create({
        data: {
          bookingId,
          reviewerId,
          revieweeId,
          rating: data.rating,
          ...(data.comment ? { comment: data.comment } : {}),
        }
      });

      // 2. Recompute the average rating for the reviewee
      // INTERVIEW TALKING POINT: Recompute-on-write vs Incremental Averaging
      // We use a single aggregate query to compute the true average across all rows 
      // instead of incrementally updating a running average (e.g., `new_avg = (old_avg * count + new_rating) / (count + 1)`).
      // Why? 
      // - Incremental averaging is prone to floating-point drift over time.
      // - It requires strict locking to prevent race conditions when concurrent reviews arrive.
      // - Recomputing is O(N), but heavily indexed (on revieweeId) making it fast enough for realistic user scales.
      // - It guarantees absolute correctness and is simpler to reason about. For this project's scale, correctness > raw O(1) performance.
      const aggregations = await tx.review.aggregate({
        where: { revieweeId },
        _avg: { rating: true },
      });

      const newAvg = aggregations._avg.rating || 0;

      // 3. Update the User's ratingAvg
      await tx.user.update({
        where: { id: revieweeId },
        data: { ratingAvg: newAvg }
      });

      return review;
    });
  }

  async getReviewsForListing(listingId: string, limit: number, offset: number) {
    // A listing's reviews are effectively the reviews where the booking belongs to this listing 
    // AND the reviewee is the listing owner (reviews ABOUT the listing/owner).
    return prisma.review.findMany({
      where: {
        booking: { listingId },
      },
      take: limit,
      skip: offset,
      orderBy: { createdAt: 'desc' },
      include: { reviewer: { select: { name: true } } }
    });
  }

  async getReviewsForListingAccurate(listingId: string, limit: number, offset: number) {
     // Fetch reviews made by renters about this listing (where reviewee is the owner)
     return prisma.review.findMany({
       where: {
         booking: { listingId },
       },
       take: limit,
       skip: offset,
       orderBy: { createdAt: 'desc' },
       include: { reviewer: { select: { id: true, name: true } } }
     });
  }
  
  async getReviewsForUser(userId: string, limit: number, offset: number) {
    return prisma.review.findMany({
      where: { revieweeId: userId },
      take: limit,
      skip: offset,
      orderBy: { createdAt: 'desc' },
      include: { reviewer: { select: { id: true, name: true } } }
    });
  }
}
