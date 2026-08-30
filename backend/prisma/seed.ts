import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import bcrypt from 'bcryptjs';

const connectionString = process.env.DATABASE_URL;
const pool = new Pool({ connectionString });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log('Starting seed...');

  // Clear existing data to prevent unique constraint errors
  await prisma.message.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.review.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.booking.deleteMany();
  await prisma.$executeRaw`DELETE FROM "Listing"`;
  await prisma.user.deleteMany();

  // Password for all seed users
  const defaultPasswordHash = await bcrypt.hash('password123', 10);

  console.log('Creating dedicated test accounts...');
  
  const adminPasswordHash = await bcrypt.hash('Admin@12345', 10);
  await prisma.user.create({
    data: { name: 'Admin', email: 'admin@urbanpulse.com', passwordHash: adminPasswordHash, role: 'ADMIN' },
  });

  const testOwnerPasswordHash = await bcrypt.hash('Owner@12345', 10);
  await prisma.user.create({
    data: { name: 'Test Owner', email: 'owner@urbanpulse.com', passwordHash: testOwnerPasswordHash, role: 'OWNER' },
  });

  const testRenterPasswordHash = await bcrypt.hash('Renter@12345', 10);
  await prisma.user.create({
    data: { name: 'Test Renter', email: 'renter@urbanpulse.com', passwordHash: testRenterPasswordHash, role: 'RENTER' },
  });

  // 1. Create Owners
  console.log('Creating owners...');
  const owner1 = await prisma.user.create({
    data: {
      name: 'Amit Singh',
      email: 'amit.owner@example.com',
      passwordHash: defaultPasswordHash,
      role: 'OWNER',
      ratingAvg: 4.8,
    },
  });

  const owner2 = await prisma.user.create({
    data: {
      name: 'Priya Sharma',
      email: 'priya.owner@example.com',
      passwordHash: defaultPasswordHash,
      role: 'OWNER',
      ratingAvg: 4.9,
    },
  });

  // 2. Create Renters
  console.log('Creating renters...');
  const renter1 = await prisma.user.create({
    data: {
      name: 'Rahul Verma',
      email: 'rahul.renter@example.com',
      passwordHash: defaultPasswordHash,
      role: 'RENTER',
    },
  });

  const renter2 = await prisma.user.create({
    data: {
      name: 'Neha Gupta',
      email: 'neha.renter@example.com',
      passwordHash: defaultPasswordHash,
      role: 'RENTER',
    },
  });

  const renter3 = await prisma.user.create({
    data: {
      name: 'Vikas Kumar',
      email: 'vikas.renter@example.com',
      passwordHash: defaultPasswordHash,
      role: 'RENTER',
    },
  });

  // 3. Create Listings around Ludhiana, Punjab
  console.log('Creating listings...');
  const locations = [
    { lng: 75.8573, lat: 30.9010 },
    { lng: 75.8600, lat: 30.9050 },
    { lng: 75.8500, lat: 30.8950 },
    { lng: 75.8650, lat: 30.8900 },
    { lng: 75.8450, lat: 30.9100 },
  ];

  const listingData = [
    { title: 'Sony Alpha a7 IV', category: 'EQUIPMENT', price: 2500, deposit: 10000, ownerId: owner1.id, thumbnailUrl: "https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=400" },
    { title: 'DJI Mavic 3 Pro', category: 'EQUIPMENT', price: 3500, deposit: 15000, ownerId: owner2.id, thumbnailUrl: "https://images.unsplash.com/photo-1508614589041-895b88991e3e?w=400" },
    { title: 'Segway Ninebot Max', category: 'VEHICLE', price: 1000, deposit: 5000, ownerId: owner1.id, thumbnailUrl: "https://images.unsplash.com/photo-1558981403-c5f9899a28bc?w=400" },
    { title: 'DeWalt Cordless Drill', category: 'EQUIPMENT', price: 500, deposit: 2000, ownerId: owner2.id, thumbnailUrl: "https://images.unsplash.com/photo-1504148455328-c376907d081c?w=400" },
    { title: 'Portable Power Station', category: 'EQUIPMENT', price: 800, deposit: 3000, ownerId: owner1.id, thumbnailUrl: "https://images.unsplash.com/photo-1617788138017-80ad40651399?w=400" },
  ];

  const createdListings = [];

  for (let i = 0; i < listingData.length; i++) {
    const data = listingData[i];
    const loc = locations[i];
    if (!data || !loc) continue;
    
    const listing = await prisma.listing.create({
      data: {
        title: data.title,
        description: `Excellent condition ${data.title} available for rent in Ludhiana.`,
        category: data.category as any,
        pricePerDay: data.price,
        depositAmount: data.deposit,
        ownerId: data.ownerId,
        thumbnailUrl: data.thumbnailUrl,
        status: 'PUBLISHED',
      },
    });

    createdListings.push(listing);

    const offset = 0.01;
    const polygon = `POLYGON((
      ${loc.lng - offset} ${loc.lat - offset},
      ${loc.lng + offset} ${loc.lat - offset},
      ${loc.lng + offset} ${loc.lat + offset},
      ${loc.lng - offset} ${loc.lat + offset},
      ${loc.lng - offset} ${loc.lat - offset}
    ))`;

    await prisma.$executeRaw`
      UPDATE "Listing" 
      SET 
        location = ST_SetSRID(ST_MakePoint(${loc.lng}, ${loc.lat}), 4326),
        geofence = ST_GeomFromText(${polygon}, 4326)
      WHERE id = ${listing.id};
    `;
  }

  // 4. Create 2 Demo Bookings with Messages
  console.log('Creating demo bookings and messages...');

  const sonyListing = createdListings[0]!;
  const droneListing = createdListings[1]!;

  // Demo Booking 1 (Sony Alpha a7 IV between Rahul Verma and Amit Singh)
  const booking1 = await prisma.booking.create({
    data: {
      listingId: sonyListing.id,
      renterId: renter1.id,
      startDate: new Date(Date.now() + 86400000),
      endDate: new Date(Date.now() + 86400000 * 3),
      status: 'PAID',
      totalAmount: 5000,
      depositAmount: 10000,
    }
  });

  await prisma.message.createMany({
    data: [
      {
        bookingId: booking1.id,
        senderId: renter1.id,
        content: "Hi Amit! I'm interested in renting the Sony Alpha a7 IV for a commercial shoot this weekend.",
        createdAt: new Date(Date.now() - 1000 * 60 * 60 * 2),
        readAt: new Date(Date.now() - 1000 * 60 * 60 * 1.9),
      },
      {
        bookingId: booking1.id,
        senderId: owner1.id,
        content: "Hey Rahul! Yes, it's available. Includes two 128GB SD cards and 3 battery packs.",
        createdAt: new Date(Date.now() - 1000 * 60 * 60 * 1.5),
        readAt: new Date(Date.now() - 1000 * 60 * 60 * 1.4),
      },
      {
        bookingId: booking1.id,
        senderId: renter1.id,
        content: "Awesome! What time works best for pickup on Friday morning?",
        createdAt: new Date(Date.now() - 1000 * 60 * 30),
        readAt: new Date(Date.now() - 1000 * 60 * 25),
      },
      {
        bookingId: booking1.id,
        senderId: owner1.id,
        content: "You can pick it up anytime after 9 AM at Model Town, Ludhiana.",
        createdAt: new Date(Date.now() - 1000 * 60 * 5),
        readAt: null,
      }
    ]
  });

  // Demo Booking 2 (DJI Mavic 3 Pro between Rahul Verma and Priya Sharma)
  const booking2 = await prisma.booking.create({
    data: {
      listingId: droneListing.id,
      renterId: renter1.id,
      startDate: new Date(Date.now() + 86400000 * 5),
      endDate: new Date(Date.now() + 86400000 * 7),
      status: 'ACTIVE',
      totalAmount: 7000,
      depositAmount: 15000,
    }
  });

  await prisma.message.createMany({
    data: [
      {
        bookingId: booking2.id,
        senderId: renter1.id,
        content: "Hi Priya, is the DJI Mavic drone calibrated and ready for aerial video recording?",
        createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24),
        readAt: new Date(Date.now() - 1000 * 60 * 60 * 23),
      },
      {
        bookingId: booking2.id,
        senderId: owner2.id,
        content: "Hello Rahul! Yes, firmware is updated and an ND filter set is included in the hard case.",
        createdAt: new Date(Date.now() - 1000 * 60 * 60 * 12),
        readAt: new Date(Date.now() - 1000 * 60 * 60 * 11),
      },
      {
        bookingId: booking2.id,
        senderId: renter1.id,
        content: "Great, looking forward to picking it up!",
        createdAt: new Date(Date.now() - 1000 * 60 * 60 * 2),
        readAt: null,
      }
    ]
  });

  console.log('Seed completed successfully with 2 demo chat conversations.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
