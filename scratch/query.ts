import { prisma } from '../backend/src/lib/db';

async function main() {
  const listings = await prisma.listing.findMany({
    orderBy: { createdAt: 'desc' },
    take: 1,
    select: { id: true, title: true, createdAt: true }
  });
  console.log('Listings:', listings);

  const l = listings[0];
  if (l) {
    const res = await prisma.$queryRaw`SELECT ST_AsText(location) as loc FROM "Listing" WHERE id = ${l.id}`;
    console.log('Location:', res);
  }
}

main().catch(console.error).finally(() => prisma.$disconnect());
