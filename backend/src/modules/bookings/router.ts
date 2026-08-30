import { Router, Request, Response, NextFunction } from 'express';
import { BookingsService } from './service';
import { BookingStateMachine } from './stateMachine';
import { validate } from '../../middleware/validate';
import { authenticate, AuthRequest } from '../../middleware/auth';
import { CreateBookingSchema, UpdateBookingStatusSchema } from './schema';

export const bookingsRouter = Router();
const bookingsService = new BookingsService();

// Require auth for all booking routes
bookingsRouter.use(authenticate);

bookingsRouter.post('/', validate(CreateBookingSchema), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.userId;
    const result = await bookingsService.createBooking(userId, req.body);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
});

bookingsRouter.get('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.userId;
    const result = await bookingsService.getUserBookings(userId);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
});

bookingsRouter.get('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.userId;
    const id = req.params.id as string;
    const result = await bookingsService.getBooking(id, userId);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
});

// Endpoint to demonstrate state machine transition manually (e.g. for owner to mark ACTIVE)
bookingsRouter.patch('/:id/status', validate(UpdateBookingStatusSchema), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.userId;
    const id = req.params.id as string;
    const { status, meta } = req.body;
    
    // First check ownership (only owner/renter can transition, depending on state, but we'll enforce basic access here)
    await bookingsService.getBooking(id, userId); 
    
    // Attempt state machine transition
    const updated = await BookingStateMachine.transition(id, status, meta);
    res.status(200).json(updated);
  } catch (error) {
    next(error);
  }
});
