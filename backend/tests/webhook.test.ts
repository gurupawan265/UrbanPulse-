import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import express from 'express';
import crypto from 'crypto';
import { prisma } from '../src/lib/db';
import { paymentsWebhookRouter } from '../src/modules/payments/router';

describe('Webhook Test', () => {
  const webhookSecret = 'dummy_webhook_secret';
  let server: any;
  let port: number;

  beforeAll(async () => {
    await prisma.payment.deleteMany({ where: { booking: { listing: { title: 'T' } } } });
    await prisma.booking.deleteMany({ where: { listing: { title: 'T' } } });
    await prisma.listing.deleteMany({ where: { title: 'T' } });

    const app = express();
    app.use('/payments', paymentsWebhookRouter);
    
    server = app.listen(0);
    port = (server.address() as any).port;
  });

  afterAll(async () => {
    server.close();
    await prisma.$disconnect();
  });

  it('should process payment.captured webhooks correctly, including idempotency', async () => {
    const owner = await prisma.user.create({ data: { email: `owner_${Date.now()}@wh.com`, passwordHash: 'x', name: 'O', role: 'OWNER' } });
    const renter = await prisma.user.create({ data: { email: `renter_${Date.now()}@wh.com`, passwordHash: 'x', name: 'R', role: 'RENTER' } });
    const listing = await prisma.listing.create({ data: { ownerId: owner.id, title: 'T', description: 'D', category: 'VEHICLE', pricePerDay: 10, depositAmount: 5, status: 'PUBLISHED' } });
    
    const booking1 = await prisma.booking.create({
      data: {
        listingId: listing.id,
        renterId: renter.id,
        startDate: new Date(),
        endDate: new Date(),
        totalAmount: 10,
        depositAmount: 5,
        status: 'PENDING_PAYMENT',
      }
    });

    const booking2 = await prisma.booking.create({
      data: {
        listingId: listing.id,
        renterId: renter.id,
        startDate: new Date(),
        endDate: new Date(),
        totalAmount: 10,
        depositAmount: 5,
        status: 'PENDING_PAYMENT',
      }
    });

    const rzOrderId1 = `order_test_${Date.now()}`;
    const rzOrderId2 = `order_test_${Date.now() + 1}`;
    
    await prisma.payment.create({
      data: {
        bookingId: booking1.id,
        razorpayOrderId: rzOrderId1,
        status: 'CREATED'
      }
    });

    await prisma.payment.create({
      data: {
        bookingId: booking2.id,
        razorpayOrderId: rzOrderId2,
        status: 'CREATED'
      }
    });

    const payload1 = {
      account_id: 'acc_test_123',
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: `pay_test_${Date.now()}`,
            order_id: rzOrderId1,
            amount: 1000,
            currency: 'INR',
            status: 'captured'
          }
        }
      }
    };

    const payload2 = {
      account_id: 'acc_test_123',
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: `pay_test_${Date.now() + 1}`,
            order_id: rzOrderId2,
            amount: 1000,
            currency: 'INR',
            status: 'captured'
          }
        }
      }
    };

    const signature1 = crypto.createHmac('sha256', webhookSecret).update(JSON.stringify(payload1)).digest('hex');
    const signature2 = crypto.createHmac('sha256', webhookSecret).update(JSON.stringify(payload2)).digest('hex');

    // 1st request
    let response = await fetch(`http://localhost:${port}/payments/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': signature1, 'x-razorpay-event-id': 'evt_test_event1' },
      body: JSON.stringify(payload1)
    });
    expect(response.status).toBe(200);
    
    let currentBooking1 = await prisma.booking.findUnique({ where: { id: booking1.id } });
    expect(currentBooking1?.status).toBe('PAID');

    // 2nd request
    response = await fetch(`http://localhost:${port}/payments/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': signature2, 'x-razorpay-event-id': 'evt_test_event2' },
      body: JSON.stringify(payload2)
    });
    expect(response.status).toBe(200);
    
    let currentBooking2 = await prisma.booking.findUnique({ where: { id: booking2.id } });
    expect(currentBooking2?.status).toBe('PAID');

    // 3rd request (repeat 1)
    response = await fetch(`http://localhost:${port}/payments/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': signature1, 'x-razorpay-event-id': 'evt_test_event1' },
      body: JSON.stringify(payload1)
    });
    expect(response.status).toBe(200);
    
    currentBooking1 = await prisma.booking.findUnique({ where: { id: booking1.id } });
    expect(currentBooking1?.status).toBe('PAID');
  });
});
