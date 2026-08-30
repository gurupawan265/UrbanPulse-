import { Router, Request, Response, NextFunction } from 'express';
import { ChatService } from './service';
import { validate } from '../../middleware/validate';
import { authenticate, AuthRequest } from '../../middleware/auth';
import { GetMessagesSchema } from './schema';

export const chatRouter = Router();
const chatService = new ChatService();

// Require auth for all chat routes
chatRouter.use(authenticate);

// GET /chat/conversations - Returns user's conversations
chatRouter.get('/conversations', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.userId;
    const conversations = await chatService.getConversations(userId);
    res.status(200).json(conversations);
  } catch (error) {
    next(error);
  }
});

// POST /chat/:bookingId/read - Mark messages as read
chatRouter.post('/:bookingId/read', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.userId;
    const bookingId = req.params.bookingId as string;
    const result = await chatService.markAsRead(userId, bookingId);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
});

// GET /chat/:bookingId/messages - REST fallback to load message history
chatRouter.get('/:bookingId/messages', validate(GetMessagesSchema), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.userId;
    const bookingId = req.params.bookingId as string;
    const limit = Number(req.query.limit) || 50;
    const offset = Number(req.query.offset) || 0;
    
    const result = await chatService.getMessages(userId, bookingId, limit, offset);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
});
