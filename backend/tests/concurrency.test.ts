import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '../src/lib/db';
import { BookingsService } from '../src/modules/bookings/service';

describe('Concurrency Test', () => {
  const service = new BookingsService();
  
  beforeAll(async () => {
    await prisma.payment.deleteMany({ where: { booking: { listing: { title: { startsWith: 'Test Listing' } } } } });
    await prisma.booking.deleteMany({ where: { listing: { title: { startsWith: 'Test Listing' } } } });
    await prisma.listing.deleteMany({ where: { title: { startsWith: 'Test Listing' } } });
    await prisma.payment.deleteMany({ where: { booking: { renter: { email: { startsWith: 'renter_conc_' } } } } });
    await prisma.payment.deleteMany({ where: { booking: { listing: { owner: { email: { startsWith: 'owner_conc_' } } } } } });
    await prisma.notification.deleteMany({ where: { user: { email: { startsWith: 'owner_conc_' } } } });
    await prisma.notification.deleteMany({ where: { user: { email: { startsWith: 'renter_conc_' } } } });
    await prisma.booking.deleteMany({ where: { renter: { email: { startsWith: 'renter_conc_' } } } });
    await prisma.booking.deleteMany({ where: { listing: { owner: { email: { startsWith: 'owner_conc_' } } } } });
    await prisma.listing.deleteMany({ where: { owner: { email: { startsWith: 'owner_conc_' } } } });
    await prisma.user.deleteMany({ where: { email: { startsWith: 'owner_conc_' } } });
    await prisma.user.deleteMany({ where: { email: { startsWith: 'renter_conc_' } } });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('should handle 10 simultaneous booking attempts and only allow 1', async () => {
    const owner = await prisma.user.create({
      data: {
        email: `owner_conc_${Date.now()}@test.com`,
        passwordHash: 'dummy',
        name: 'Test Owner',
        role: 'OWNER'
      }
    });

    const renter = await prisma.user.create({
      data: {
        email: `renter_conc_${Date.now()}@test.com`,
        passwordHash: 'dummy',
        name: 'Test Renter',
        role: 'RENTER'
      }
    });

    const listing = await prisma.listing.create({
      data: {
        ownerId: owner.id,
        title: 'Test Listing',
        description: 'Test',
        category: 'EQUIPMENT',
        pricePerDay: 100,
        depositAmount: 50,
        status: 'PUBLISHED'
      }
    });
    
    await prisma.$executeRaw`UPDATE "Listing" SET location = ST_SetSRID(ST_MakePoint(75, 30), 4326) WHERE id = ${listing.id}`;

    const startDate = new Date();
    startDate.setDate(startDate.getDate() + 1);
    const endDate = new Date();
    endDate.setDate(endDate.getDate() + 3);

    const attempts = Array.from({ length: 10 }).map(async (_, i) => {
      try {
        const res = await service.createBooking(renter.id, {
          listingId: listing.id,
          startDate: startDate.toISOString(),
          endDate: endDate.toISOString()
        });
        return { status: 201, res };
      } catch (err: any) {
        return { status: err.status || 500, err };
      }
    });

    const results = await Promise.all(attempts);
    
    const successes = results.filter(r => r.status === 201).length;
    const conflicts = results.filter(r => r.status === 409).length;

    expect(successes).toBe(1);
    expect(conflicts).toBe(9);
  }, 15000);
});
