import { prisma } from './backend/src/lib/db';

async function main() {
  const res = await prisma.$queryRawUnsafe(`
    SELECT b.id, b."startDate", b."endDate", b.status, l.title 
    FROM "Booking" b 
    JOIN "Listing" l ON b."listingId" = l.id 
    WHERE l.title = 'Test Listing';
  `);
  console.log(res);
}

main().finally(() => prisma.$disconnect());
