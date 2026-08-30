import { Router, Request, Response, NextFunction } from 'express';
import { ReviewsService } from './service';
import { validate } from '../../middleware/validate';
import { authenticate, AuthRequest } from '../../middleware/auth';
import { CreateReviewSchema, GetReviewsSchema } from './schema';

export const reviewsRouter = Router();
const reviewsService = new ReviewsService();

// POST /reviews/bookings/:id
reviewsRouter.post('/bookings/:id', authenticate, validate(CreateReviewSchema), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.userId;
    const bookingId = req.params.id as string;
    
    const result = await reviewsService.createReview(bookingId, userId, req.body);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
});

// GET /reviews/listings/:id
reviewsRouter.get('/listings/:id', validate(GetReviewsSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const listingId = req.params.id as string;
    const limit = Number(req.query.limit);
    const offset = Number(req.query.offset);
    
    const result = await reviewsService.getReviewsForListing(listingId, limit, offset);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
});

// GET /reviews/users/:id
reviewsRouter.get('/users/:id', validate(GetReviewsSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.params.id as string;
    const limit = Number(req.query.limit);
    const offset = Number(req.query.offset);
    
    const result = await reviewsService.getReviewsForUser(userId, limit, offset);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
});
