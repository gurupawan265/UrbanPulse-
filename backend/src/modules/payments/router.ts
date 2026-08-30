import express, { Router, Request, Response, NextFunction } from 'express';
import { PaymentsService } from './service';
import { validate } from '../../middleware/validate';
import { authenticate, AuthRequest } from '../../middleware/auth';
import { CreateOrderSchema, RefundPaymentSchema, VerifyPaymentSchema } from './schema';

const paymentsService = new PaymentsService();

// ============================================================================
// WEBHOOK ROUTER (MUST BE MOUNTED BEFORE express.json() IN index.ts)
// ============================================================================
export const paymentsWebhookRouter = Router();

// We need the raw unparsed body Buffer to verify the Razorpay HMAC signature.
// If express.json() runs first, it parses the body into an object and we lose 
// the exact raw byte sequence needed for a correct cryptographic hash.
paymentsWebhookRouter.post('/webhook', express.raw({ type: 'application/json' }), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const signature = req.headers['x-razorpay-signature'] as string;
    if (!signature) {
      res.status(400).send('Missing signature');
      return;
    }

    // req.body is a Buffer here because of express.raw()
    const eventId = req.headers['x-razorpay-event-id'] as string | undefined;
    await paymentsService.handleWebhook(req.body, signature, eventId);
    
    // Always respond 200 OK quickly so Razorpay doesn't retry
    res.status(200).send('OK');
  } catch (error) {
    console.error('Webhook error:', error);
    // Even on error, it's sometimes better to return 200 to stop retries if the error is unrecoverable,
    // but a 400 is appropriate for invalid signatures.
    res.status(400).send('Webhook Error');
  }
});

// ============================================================================
// STANDARD PAYMENTS ROUTER
// ============================================================================
export const paymentsRouter = Router();

paymentsRouter.use(authenticate);

paymentsRouter.post('/create-order', validate(CreateOrderSchema), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.userId;
    const { bookingId } = req.body;
    const result = await paymentsService.createOrder(userId, bookingId);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
});

paymentsRouter.post('/verify', validate(VerifyPaymentSchema), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.userId;
    const result = await paymentsService.verifyPayment(userId, req.body);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
});

paymentsRouter.post('/:bookingId/refund', validate(RefundPaymentSchema), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.userId;
    const bookingId = req.params.bookingId as string;
    const { amount } = req.body;
    const result = await paymentsService.refundPayment(userId, bookingId, amount);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
});
