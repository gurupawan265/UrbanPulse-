import { z } from 'zod';

export const CreateOrderSchema = z.object({
  body: z.object({
    bookingId: z.string().uuid(),
  }),
});

export const RefundPaymentSchema = z.object({
  body: z.object({
    amount: z.number().positive().optional(), // If not provided, full refund
  }),
});

export const VerifyPaymentSchema = z.object({
  body: z.object({
    razorpayOrderId: z.string().min(1),
    razorpayPaymentId: z.string().min(1),
    razorpaySignature: z.string().min(1),
  }),
});

export type CreateOrderDto = z.infer<typeof CreateOrderSchema>['body'];
export type RefundPaymentDto = z.infer<typeof RefundPaymentSchema>['body'];
export type VerifyPaymentDto = z.infer<typeof VerifyPaymentSchema>['body'];
