import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';

const adapter = new PrismaPg(new Pool({ connectionString: process.env.DATABASE_URL }));
const p = new PrismaClient({ adapter });

async function count() {
  const users = await p.user.count();
  const listings = await p.listing.count();
  const bookings = await p.booking.count();
  const payments = await p.payment.count();
  console.log(`Seed Verification:\nUsers: ${users}\nListings: ${listings}\nBookings: ${bookings}\nPayments: ${payments}`);
}
count().finally(() => p.$disconnect());
