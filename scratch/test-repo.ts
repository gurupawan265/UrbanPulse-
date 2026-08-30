import { prisma } from '../backend/src/lib/db';
import { ListingsRepository } from '../backend/src/modules/listings/repository';

async function main() {
  const repo = new ListingsRepository();
  const ownerId = "test-owner-id"; // Just a dummy string, Prisma might fail if it's a foreign key to User
  
  // Let's first get a real user from DB
  const user = await prisma.user.findFirst();
  if (!user) {
    console.log("No users found in db");
    return;
  }

  try {
    const listing = await repo.createListing(user.id, {
      title: "Test Listing",
      description: "A cool test listing",
      category: "EQUIPMENT",
      pricePerDay: 100,
      depositAmount: 50,
      location: { lat: 30.9, lng: 75.8 },
      geofence: { type: 'circle', radiusMeters: 5000 }
    });
    console.log("Success:", listing);
  } catch (err) {
    console.error("Failed:", err);
  }
}

main().finally(() => prisma.$disconnect());
