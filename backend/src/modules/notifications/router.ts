import { Router, Request, Response, NextFunction } from 'express';
import { notificationService } from './service';
import { validate } from '../../middleware/validate';
import { authenticate, AuthRequest } from '../../middleware/auth';
import { GetNotificationsSchema, ReadNotificationSchema } from './schema';

export const notificationsRouter = Router();

notificationsRouter.use(authenticate);

notificationsRouter.get('/', validate(GetNotificationsSchema), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.userId;
    const isReadParam = req.query.isRead;
    const isRead = isReadParam === 'true' ? true : isReadParam === 'false' ? false : undefined;
    const limit = req.query.limit ? Number(req.query.limit) : 20;
    const offset = req.query.offset ? Number(req.query.offset) : 0;

    const result = await notificationService.getUserNotifications(userId, isRead, limit, offset);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
});

notificationsRouter.post('/:id/read', validate(ReadNotificationSchema), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.userId;
    const id = req.params.id as string;
    const result = await notificationService.markAsRead(id, userId);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
});

notificationsRouter.post('/read-all', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.userId;
    const result = await notificationService.markAllAsRead(userId);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
});
