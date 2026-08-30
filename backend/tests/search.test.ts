import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '../src/lib/db';
import { ListingsRepository } from '../src/modules/listings/repository';
import { BookingsRepository } from '../src/modules/bookings/repository';

describe('Search Test', () => {
  const listingsRepo = new ListingsRepository();
  const bookingsRepo = new BookingsRepository();

  beforeAll(async () => {
    await prisma.booking.deleteMany({ where: { listing: { title: { startsWith: 'Nearby ' } } } });
    await prisma.booking.deleteMany({ where: { listing: { title: { startsWith: 'Far ' } } } });
    await prisma.booking.deleteMany({ where: { listing: { title: { startsWith: 'Test Listing' } } } });
    await prisma.listing.deleteMany({ where: { title: { startsWith: 'Nearby ' } } });
    await prisma.booking.deleteMany({ where: { renter: { email: { startsWith: 'renter_search_' } } } });
    await prisma.booking.deleteMany({ where: { listing: { owner: { email: { startsWith: 'owner_search_' } } } } });
    await prisma.listing.deleteMany({ where: { owner: { email: { startsWith: 'owner_search_' } } } });
    await prisma.user.deleteMany({ where: { email: { startsWith: 'owner_search_' } } });
    await prisma.user.deleteMany({ where: { email: { startsWith: 'renter_search_' } } });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('should search for listings correctly and exclude booked listings', async () => {
    const owner = await prisma.user.create({ data: { email: `owner_search_${Date.now()}@test.com`, passwordHash: 'x', name: 'O', role: 'OWNER' } });
    const renter = await prisma.user.create({ data: { email: `renter_search_${Date.now()}@test.com`, passwordHash: 'x', name: 'R', role: 'RENTER' } });

    // Nearby 1
    const l1 = await listingsRepo.createListing(owner.id, {
      title: 'Search Nearby 1', description: 'D', category: 'VEHICLE', pricePerDay: 10, depositAmount: 5,
      location: { lat: 30.001, lng: 75.001 },
      geofence: { type: 'circle', radiusMeters: 1000 } as any
    });

    // Nearby 2
    const l2 = await listingsRepo.createListing(owner.id, {
      title: 'Search Nearby 2', description: 'D', category: 'VEHICLE', pricePerDay: 10, depositAmount: 5,
      location: { lat: 30.002, lng: 75.002 },
      geofence: { type: 'circle', radiusMeters: 1000 } as any
    });

    // Far 1 (Delhi roughly)
    const l3 = await listingsRepo.createListing(owner.id, {
      title: 'Search Far 1', description: 'D', category: 'VEHICLE', pricePerDay: 10, depositAmount: 5,
      location: { lat: 28.7041, lng: 77.1025 },
      geofence: { type: 'circle', radiusMeters: 1000 } as any
    });

    // Add "Search Test Listing" at exact center so we have 3 nearby
    const l4 = await listingsRepo.createListing(owner.id, {
      title: 'Search Test Listing',
      description: 'Test',
      category: 'EQUIPMENT',
      pricePerDay: 50,
      depositAmount: 10,
      location: { lat: 30.000, lng: 75.000 },
      geofence: { type: 'circle', radiusMeters: 100 } as any
    });
    await prisma.listing.update({ where: { id: l4.id }, data: { status: 'PUBLISHED' } });

    const searchCenter = { lat: 30.000, lng: 75.000, radiusKm: 10 };
    const startDate = new Date(); startDate.setDate(startDate.getDate() + 1);
    const endDate = new Date(); endDate.setDate(endDate.getDate() + 3);

    let results: any[] = await listingsRepo.searchListings({
      q: 'Search', lat: searchCenter.lat, lng: searchCenter.lng, radiusKm: searchCenter.radiusKm,
      startDate: startDate.toISOString(), endDate: endDate.toISOString(),
      limit: 10, offset: 0, sortBy: 'distance'
    }) as any[];

    expect(results.length).toBe(3); // Search Nearby 1, Search Nearby 2, Search Test Listing

    // Create Booking on L1
    await bookingsRepo.createBookingWithLock(renter.id, {
      listingId: l1.id,
      startDate: startDate.toISOString(),
      endDate: endDate.toISOString()
    });

    // Search Again
    results = await listingsRepo.searchListings({
      q: 'Search', lat: searchCenter.lat, lng: searchCenter.lng, radiusKm: searchCenter.radiusKm,
      startDate: startDate.toISOString(), endDate: endDate.toISOString(),
      limit: 10, offset: 0, sortBy: 'distance'
    }) as any[];

    expect(results.length).toBe(2); // Should exclude L1 now
  });
});
