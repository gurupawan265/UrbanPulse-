import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Connecting to database...');
  await prisma.$connect();
  console.log('Successfully connected to database.');
  
  // Test a simple query to ensure the connection works
  const result = await prisma.$queryRaw`SELECT 1 as result`;
  console.log('Query result:', result);
}

main()
  .catch((e) => {
    console.error('Connection failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
