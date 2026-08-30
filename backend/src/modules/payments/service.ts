import crypto from 'crypto';
import { razorpay } from '../../lib/razorpay';
import { PaymentsRepository } from './repository';
import { BookingsRepository } from '../bookings/repository';
import { BookingStateMachine } from '../bookings/stateMachine';

/* 
 * PAYMENT STATE MACHINE DIAGRAM
 * 
 * Payment.status:
 * 
 * [ CREATED ] ──(webhook: payment.captured)──> [ CAPTURED ] ──(manual refund)──> [ REFUNDED ]
 *      │
 *      └──(webhook: payment.failed)────> [ FAILED ]
 * 
 * How it maps to Booking.status:
 * Payment CREATED  => Booking PENDING_PAYMENT
 * Payment CAPTURED => Booking PAID
 * Payment FAILED   => Booking CANCELLED
 * Payment REFUNDED => Booking REFUNDED
 */

export class PaymentsService {
  private repository = new PaymentsRepository();
  private bookingsRepo = new BookingsRepository();
  private webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET || 'dummy_webhook_secret';

  async createOrder(userId: string, bookingId: string) {
    const booking = await this.bookingsRepo.getBookingById(bookingId);
    if (!booking) {
      throw { status: 404, message: 'Booking not found' };
    }

    if (booking.renterId !== userId) {
      throw { status: 403, message: 'Forbidden: You do not own this booking' };
    }

    if (booking.status !== 'PENDING_PAYMENT') {
      throw { status: 400, message: 'Booking is not in PENDING_PAYMENT status' };
    }

    // Razorpay amount is in smallest currency unit (paise for INR)
    const amountInPaise = Math.round(Number(booking.totalAmount) * 100);

    try {
      const order = await razorpay.orders.create({
        amount: amountInPaise,
        currency: "INR",
        receipt: `receipt_${bookingId}`,
        notes: { bookingId, userId }
      });

      const payment = await this.repository.upsertPaymentOrder(booking.id, Number(booking.totalAmount), order.id);

      return {
        order_id: order.id,
        amount: order.amount,
        currency: order.currency,
        key_id: process.env.RAZORPAY_KEY_ID,
      };
    } catch (error: any) {
      if (error?.statusCode === 400 || error?.error?.code === 'BAD_REQUEST_ERROR') {
        throw { status: 400, message: 'International payment restriction or invalid payment details. Please try another card or payment method.' };
      }
      throw error;
    }
  }

  async verifyPayment(userId: string, payload: { razorpayOrderId: string, razorpayPaymentId: string, razorpaySignature: string }) {
    const { razorpayOrderId, razorpayPaymentId, razorpaySignature } = payload;
    
    // 1. Verify Signature synchronously
    const body = razorpayOrderId + "|" + razorpayPaymentId;
    const expectedSignature = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET || 'dummy_key_secret')
      .update(body.toString())
      .digest('hex');

    const isSignatureValid = crypto.timingSafeEqual(
      Buffer.from(expectedSignature),
      Buffer.from(razorpaySignature)
    );

    if (!isSignatureValid) {
      throw { status: 400, message: 'Invalid signature' };
    }

    // 2. Update Payment and Booking status
    const payment = await this.repository.getPaymentByOrderId(razorpayOrderId);
    if (!payment) {
      throw { status: 404, message: 'Payment record not found for this order' };
    }

    // Optional: Check if already CAPTURED to avoid duplicate processing
    if (payment.status === 'CAPTURED') {
      return { success: true, message: 'Payment already processed' };
    }

    await this.repository.updatePaymentStatus(
      payment.id, 
      'CAPTURED', 
      razorpayPaymentId, 
      razorpaySignature, 
      { source: 'frontend_verify', verifiedAt: new Date().toISOString() }
    );
    
    await BookingStateMachine.transition(payment.bookingId, 'PAID', { paymentId: payment.id });
    
    return { success: true, bookingId: payment.bookingId };
  }

  async handleWebhook(rawBody: Buffer, signature: string, headerEventId?: string) {
    // 1. Verify Signature
    const expectedSignature = crypto
      .createHmac('sha256', this.webhookSecret)
      .update(rawBody)
      .digest('hex');

    // INTERVIEW TALKING POINT: Constant-time comparison
    // Why use crypto.timingSafeEqual?
    // A standard string comparison (===) fails early as soon as it finds a mismatched character. 
    // An attacker can repeatedly send slightly modified signatures and measure the precise time 
    // it takes the server to respond. By analyzing these microsecond timing differences, they 
    // can deduce the correct signature character by character. `timingSafeEqual` always takes 
    // the exact same amount of time regardless of where the mismatch occurs, mitigating this attack.
    const isSignatureValid = crypto.timingSafeEqual(
      Buffer.from(expectedSignature),
      Buffer.from(signature)
    );

    if (!isSignatureValid) {
      throw { status: 400, message: 'Invalid signature' };
    }

    // 2. Parse payload
    const payload = JSON.parse(rawBody.toString('utf8'));
    const event = payload.event;
    
    // Use header event ID if provided, otherwise fallback to generating one from payload
    const eventId = headerEventId || `${payload.account_id}_${event}_${payload.payload?.payment?.entity?.id}`;

    const paymentEntity = payload.payload.payment.entity;
    const orderId = paymentEntity.order_id;

    const payment = await this.repository.getPaymentByOrderId(orderId);
    if (!payment) {
      console.warn(`Payment not found for order ${orderId}`);
      return; // Acknowledge early if we don't care about this order
    }

    // 3. Idempotency Check
    // INTERVIEW TALKING POINT: Idempotency in webhooks
    // Razorpay will retry webhooks if we don't return a 2xx or if there's a timeout.
    // If we process the same `payment.captured` event twice, we might erroneously 
    // emit duplicate notifications or trigger side-effects twice. By checking if this 
    // specific event ID is already stored in our JSON payload tracking, we return 200 
    // immediately without reapplying side effects. 
    // (Note: In a high-throughput system, a dedicated ProcessedWebhookEvent table with 
    // a unique constraint on event_id is better for transactional guarantees).
    const rawPayloadData = payment.rawWebhookPayload as any;
    if (rawPayloadData && rawPayloadData.processedEvents && rawPayloadData.processedEvents.includes(eventId)) {
      console.log(`Idempotency hit: Event ${eventId} already processed.`);
      return;
    }

    const updatedEvents = rawPayloadData?.processedEvents ? [...rawPayloadData.processedEvents, eventId] : [eventId];

    // 4. Handle specific events
    // NOTE: In a larger system, we would enqueue this work to a background job queue (e.g. BullMQ)
    // so the webhook endpoint can return 200 OK instantly. For this portfolio scale, inline is fine.
    
    if (event === 'payment.captured') {
      await this.repository.updatePaymentStatus(
        payment.id, 
        'CAPTURED', 
        paymentEntity.id, 
        signature, 
        { ...payload, processedEvents: updatedEvents }
      );
      
      // State machine transition
      await BookingStateMachine.transition(payment.bookingId, 'PAID', { paymentId: payment.id });
      
      // (Stub) Emit notification to renter and owner
      console.log(`[Notification Stub] Payment Captured for Booking ${payment.bookingId}. Notifying users.`);

    } else if (event === 'payment.failed') {
      await this.repository.updatePaymentStatus(
        payment.id, 
        'FAILED', 
        paymentEntity.id, 
        signature, 
        { ...payload, processedEvents: updatedEvents }
      );
      
      // State machine transition to cancel the booking
      await BookingStateMachine.transition(payment.bookingId, 'CANCELLED', { reason: 'Payment failed' });
      
      console.log(`[Notification Stub] Payment Failed for Booking ${payment.bookingId}. Notifying renter.`);
    }
  }

  async refundPayment(userId: string, bookingId: string, amount?: number) {
    const booking = await this.bookingsRepo.getBookingById(bookingId);
    if (!booking) {
      throw { status: 404, message: 'Booking not found' };
    }

    // Only owner (or admin theoretically) can issue a refund
    if (booking.listing.ownerId !== userId) {
      throw { status: 403, message: 'Only the owner can refund this booking' };
    }

    const payment = await this.repository.getPaymentByBookingId(bookingId);
    if (!payment || payment.status !== 'CAPTURED' || !payment.razorpayPaymentId) {
      throw { status: 400, message: 'Payment cannot be refunded in its current state' };
    }

    // Razorpay refund
    const refundData: any = {};
    if (amount) {
      refundData.amount = Math.round(amount * 100);
    }
    
    await razorpay.payments.refund(payment.razorpayPaymentId, refundData);

    // Update DB status
    await this.repository.updatePaymentStatus(payment.id, 'REFUNDED');
    await BookingStateMachine.transition(bookingId, 'REFUNDED', { refundAmount: amount || (payment as any).amount });

    return { success: true, bookingId };
  }
}
