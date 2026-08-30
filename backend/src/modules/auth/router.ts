import { Router, Request, Response, NextFunction } from 'express';
import { AuthService } from './service';
import { validate } from '../../middleware/validate';
import { RegisterSchema, LoginSchema } from './schema';
import { loginLimiter } from '../../middleware/rateLimiter';

export const authRouter = Router();
const authService = new AuthService();

authRouter.post('/register', validate(RegisterSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await authService.register(req.body);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
});

authRouter.post('/login', loginLimiter, validate(LoginSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await authService.login(req.body);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
});
