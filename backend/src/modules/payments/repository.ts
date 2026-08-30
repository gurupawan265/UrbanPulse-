import { prisma } from '../../lib/db';
import { PaymentStatus } from '@prisma/client';

export class PaymentsRepository {
  async upsertPaymentOrder(bookingId: string, amount: number, razorpayOrderId: string) {
    return prisma.payment.upsert({
      where: { bookingId },
      create: {
        bookingId,
        razorpayOrderId,
        status: 'CREATED',
      },
      update: {
        razorpayOrderId,
        status: 'CREATED',
      },
    });
  }

  async getPaymentByOrderId(razorpayOrderId: string) {
    return prisma.payment.findUnique({
      where: { razorpayOrderId },
    });
  }

  async getPaymentByBookingId(bookingId: string) {
    return prisma.payment.findUnique({
      where: { bookingId },
    });
  }

  async updatePaymentStatus(
    id: string, 
    status: PaymentStatus, 
    razorpayPaymentId?: string,
    razorpaySignature?: string,
    rawWebhookPayload?: any
  ) {
    return prisma.payment.update({
      where: { id },
      data: {
        status,
        ...(razorpayPaymentId && { razorpayPaymentId }),
        ...(razorpaySignature && { razorpaySignature }),
        ...(rawWebhookPayload && { rawWebhookPayload }),
      },
    });
  }
}
