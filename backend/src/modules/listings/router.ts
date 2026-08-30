import { Router, Request, Response, NextFunction } from 'express';
import { ListingsService } from './service';
import { validate } from '../../middleware/validate';
import { authenticate, AuthRequest } from '../../middleware/auth';
import { CreateListingSchema, SearchListingsSchema, CheckGeofenceSchema } from './schema';
import { searchLimiter } from '../../middleware/rateLimiter';

export const listingsRouter = Router();
const listingsService = new ListingsService();

listingsRouter.post('/', authenticate, validate(CreateListingSchema), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.userId;
    const result = await listingsService.createListing(userId, req.body);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
});

listingsRouter.get('/search', searchLimiter, validate(SearchListingsSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await listingsService.searchListings(req.query as any);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
});

listingsRouter.get('/:id/check-in-geofence', validate(CheckGeofenceSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { lat, lng } = req.query as any;
    const id = req.params.id as string;
    const result = await listingsService.checkInGeofence(id, Number(lat), Number(lng));
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
});

listingsRouter.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params.id as string;
    const result = await listingsService.getListingById(id);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
});
